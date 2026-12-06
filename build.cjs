#!/usr/bin/env node
/* Builds every addon in addons/ into dist/<id>-<version>.zip and writes index.json, the list
   DevRelay's addon marketplace reads. Run: node build.cjs
   - Files from shared/ are copied into an addon when it uses them (<script src="/lua.js">,
     <link href="/ui.css">), and "/* @include lua.js *\/" in a .js file is replaced by that file.
   - An addon's templates/ folder is not zipped as files: "/* @templates *\/" in a .js file becomes
     var TEMPLATES = { "path": "text", … }. Plugin pages can't fetch() their own files (they are
     sandboxed), so text they need goes into scripts.
   - Each zip's SHA-256 goes into index.json; DevRelay refuses a download that does not match. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');

const ROOT = __dirname, ADDONS = path.join(ROOT, 'addons'), SHARED = path.join(ROOT, 'shared'), DIST = path.join(ROOT, 'dist');
const AUTHOR = 'JoKeR';

function crc32(buf) { return zlib.crc32(buf) >>> 0; }
/* A plain zip writer (deflate), with forward-slash paths and a fixed date so builds are repeatable. */
function zip(entries) {
  const locals = [], central = [];
  let offset = 0;
  const time = 0, date = (2026 - 1980) << 9 | 1 << 5 | 1;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8'), deflated = zlib.deflateRawSync(data, { level: 9 }), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(deflated.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, deflated);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(deflated.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += 30 + nameBuf.length + deflated.length;
  }
  const centralBuf = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

function filesIn(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.') || e.name === 'addon.json' || (!base && e.name === 'templates')) continue;
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...filesIn(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out;
}

function build(id) {
  const dir = path.join(ADDONS, id);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'plugin.json'), 'utf8'));
  if (meta.id !== id) throw Error(id + ': plugin.json id is "' + meta.id + '"');
  const extra = fs.existsSync(path.join(dir, 'addon.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'addon.json'), 'utf8')) : {};
  const sharedNames = fs.readdirSync(SHARED);
  const entries = [], used = new Set();
  for (const rel of filesIn(dir)) {
    let data = fs.readFileSync(path.join(dir, rel));
    if (/\.(js|html|css)$/.test(rel)) {
      let text = data.toString('utf8');
      text = text.replace(/\/\* @include ([\w.-]+) \*\//g, (_, name) => {
        if (fs.existsSync(path.join(dir, name))) return fs.readFileSync(path.join(dir, name), 'utf8');
        if (!sharedNames.includes(name)) throw Error(id + ': unknown include ' + name);
        return fs.readFileSync(path.join(SHARED, name), 'utf8');
      });
      text = text.replace(/\/\* @templates \*\//g, () => {
        const tdir = path.join(dir, 'templates');
        if (!fs.existsSync(tdir)) throw Error(id + ': @templates needs a templates/ folder');
        const all = {};
        for (const t of filesIn(tdir)) all[t] = fs.readFileSync(path.join(tdir, t), 'utf8').replace(/\r\n/g, '\n');
        return 'var TEMPLATES = ' + JSON.stringify(all, null, 1) + ';';
      });
      for (const name of sharedNames) if (text.includes('"/' + name + '"')) used.add(name);
      data = Buffer.from(text.replace(/\r\n/g, '\n'), 'utf8');
    }
    entries.push({ name: rel, data });
  }
  for (const name of used) if (!entries.some((e) => e.name === name)) entries.push({ name, data: Buffer.from(fs.readFileSync(path.join(SHARED, name), 'utf8').replace(/\r\n/g, '\n')) });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  if (!entries.some((e) => e.name === meta.main)) throw Error(id + ': main script ' + meta.main + ' is missing');
  const buf = zip(entries), file = id + '-' + meta.version + '.zip';
  fs.writeFileSync(path.join(DIST, file), buf);
  return {
    id, name: meta.name, description: meta.description, version: meta.version, author: extra.author || AUTHOR,
    permissions: meta.permissions || [], tags: extra.tags || [], minApp: extra.minApp || '', changes: extra.changes || '',
    url: 'dist/' + file, sha256: crypto.createHash('sha256').update(buf).digest('hex'), size: buf.length,
  };
}

fs.mkdirSync(DIST, { recursive: true });
const ids = fs.readdirSync(ADDONS, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const addons = ids.map(build);
const keep = new Set(addons.map((a) => path.basename(a.url)));
for (const f of fs.readdirSync(DIST)) if (f.endsWith('.zip') && !keep.has(f)) fs.rmSync(path.join(DIST, f));
fs.writeFileSync(path.join(ROOT, 'index.json'), JSON.stringify({ version: 1, addons }, null, 2) + '\n');
for (const a of addons) console.log(a.id.padEnd(20), a.version.padEnd(8), String(a.size).padStart(7) + ' bytes', a.sha256.slice(0, 12));
