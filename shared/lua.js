/* Shared helpers for DevRelay addons that read FiveM Lua projects.
   Copied into each addon that uses it when the addons are built. */
(function (root) {
  "use strict";

  /* Returns the code with comments replaced by spaces, so positions and line numbers stay the same.
     Strings are kept, because callback, event and command names live in them. */
  function stripComments(text, strings) {
    var out = text.split(""), i = 0, n = text.length;
    function blank(a, b) { for (var k = a; k < b; k++) if (out[k] !== "\n") out[k] = " "; }
    function longEnd(at) {
      var m = /^\[(=*)\[/.exec(text.slice(at, at + 64));
      if (!m) return -1;
      var close = "]" + m[1] + "]", end = text.indexOf(close, at + m[0].length);
      return end < 0 ? n : end + close.length;
    }
    while (i < n) {
      var c = text[i];
      if (c === "-" && text[i + 1] === "-") {
        var end = text[i + 2] === "[" ? longEnd(i + 2) : -1;
        if (end < 0) { end = text.indexOf("\n", i); if (end < 0) end = n; }
        blank(i, end); i = end; continue;
      }
      if (c === '"' || c === "'") {
        var s0 = ++i;
        while (i < n && text[i] !== c && text[i] !== "\n") i += text[i] === "\\" ? 2 : 1;
        if (strings) blank(s0, Math.min(i, n));
        i++; continue;
      }
      if (c === "[" && (text[i + 1] === "[" || text[i + 1] === "=")) {
        var e = longEnd(i);
        if (e > 0) { if (strings) blank(i + 1, e - 1); i = e; continue; }
      }
      i++;
    }
    return out.join("");
  }

  /* 1-based line and column of an index in text. */
  function position(text, index) {
    var line = 1, last = -1;
    for (var i = text.indexOf("\n"); i >= 0 && i < index; i = text.indexOf("\n", i + 1)) { line++; last = i; }
    return { line: line, column: index - last };
  }

  function dirOf(rel) { var i = rel.lastIndexOf("/"); return i < 0 ? "" : rel.slice(0, i); }
  function baseName(path) { return path.split("/").pop(); }

  /* Glob from fxmanifest ("client/*.lua", "**\/*.lua") to a RegExp over paths in the resource. */
  function globRe(glob) {
    var s = glob.replace(/^\.?\//, "").replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*\*\/?/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, "(?:.*/)?");
    return new RegExp("^" + s + "$", "i");
  }

  /* Reads fxmanifest.lua (or __resource.lua): scripts per side, dependencies and simple fields. */
  function parseManifest(text) {
    var code = stripComments(text), m = { client: [], server: [], shared: [], dependencies: [], fields: {}, exports: [], serverExports: [] };
    var re = /(^|\n)\s*([a-z_0-9]+)\s*(\{[\s\S]*?\}|['"][^'"\n]*['"]|\[\[[\s\S]*?\]\])/g, x;
    while ((x = re.exec(code))) {
      var key = x[2], raw = x[3], values = [];
      var sv = /['"]([^'"\n]*)['"]/g, y;
      if (raw[0] === "[") values = [raw.slice(2, -2)];
      else while ((y = sv.exec(raw))) values.push(y[1]);
      if (/^client_scripts?$/.test(key)) m.client = m.client.concat(values);
      else if (/^server_scripts?$/.test(key)) m.server = m.server.concat(values);
      else if (/^shared_scripts?$/.test(key)) m.shared = m.shared.concat(values);
      else if (/^dependenc(y|ies)$/.test(key)) m.dependencies = m.dependencies.concat(values);
      else if (key === "exports" || key === "client_exports") m.exports = m.exports.concat(values);
      else if (key === "server_exports") m.serverExports = m.serverExports.concat(values);
      else if (values.length === 1 && raw[0] !== "{") m.fields[key] = values[0];
      else if (values.length) m.fields[key] = values;
    }
    return m;
  }

  /* Guesses client/server/shared from the path when the manifest does not say. */
  function sideFromPath(rel) {
    var p = "/" + rel.toLowerCase();
    if (/\/(client|cl)(\/|_|\.)|\/cl_[^/]*$|\/client[^/]*\.lua$/.test(p)) return "client";
    if (/\/(server|sv)(\/|_|\.)|\/sv_[^/]*$|\/server[^/]*\.lua$/.test(p)) return "server";
    if (/\/(shared|sh|config|locales?)(\/|_|\.)|\/sh_[^/]*$|\/config[^/]*\.lua$/.test(p)) return "shared";
    return "unknown";
  }

  /* Loads every Lua file in the project once. Returns
     { files: [{ rel, text, code, side, resource }], resources: { dir: { name, dir, manifest, rel } } } */
  async function loadProject(devrelay, opts) {
    opts = opts || {};
    var list = (await devrelay.files.list(".lua")).filter(function (f) { return /\.lua$/i.test(f) && !/(^|\/)(node_modules|\.git|cache)\//.test(f); });
    var limit = opts.limit || 1500, resources = {};
    for (var i = 0; i < list.length; i++) {
      var name = baseName(list[i]).toLowerCase();
      if (name === "fxmanifest.lua" || name === "__resource.lua") {
        var dir = dirOf(list[i]);
        if (resources[dir] && name === "__resource.lua") continue;
        try { resources[dir] = { name: baseName(dir) || "(project root)", dir: dir, rel: list[i], manifest: parseManifest(await devrelay.files.read(list[i])) }; } catch (e) {}
      }
    }
    var files = [], wanted = list.filter(function (f) { var b = baseName(f).toLowerCase(); return b !== "fxmanifest.lua" && b !== "__resource.lua"; }).slice(0, limit);
    var chunks = 12;
    for (var k = 0; k < wanted.length; k += chunks) {
      var batch = wanted.slice(k, k + chunks);
      var texts = await Promise.all(batch.map(function (rel) { return devrelay.files.read(rel).catch(function () { return null; }); }));
      batch.forEach(function (rel, j) { if (texts[j] != null) files.push(fileInfo(rel, texts[j], resources)); });
    }
    return { files: files, resources: resources, truncated: list.length > limit };
  }

  function resourceOf(rel, resources) {
    var best = null;
    for (var dir in resources) if ((dir === "" || rel === dir || rel.indexOf(dir + "/") === 0) && (!best || dir.length > best.dir.length)) best = resources[dir];
    return best;
  }

  function fileInfo(rel, text, resources) {
    var res = resourceOf(rel, resources), side = "unknown";
    if (res) {
      var inner = res.dir ? rel.slice(res.dir.length + 1) : rel, m = res.manifest;
      var hit = function (globs) { return globs.some(function (g) { return !/^@/.test(g) && globRe(g).test(inner); }); };
      side = hit(m.shared) ? "shared" : hit(m.client) ? "client" : hit(m.server) ? "server" : "unknown";
    }
    if (side === "unknown") side = sideFromPath(rel);
    return { rel: rel, text: text, code: stripComments(text), masked: stripComments(text, true), side: side, resource: res ? res.name : "" };
  }

  /* Replaces one file in a loaded project after a save. */
  function update(project, rel, text) {
    if (!/\.lua$/i.test(rel)) return false;
    var b = baseName(rel).toLowerCase();
    if (b === "fxmanifest.lua" || b === "__resource.lua") {
      project.resources[dirOf(rel)] = { name: baseName(dirOf(rel)) || "(project root)", dir: dirOf(rel), rel: rel, manifest: parseManifest(text) };
      project.files = project.files.map(function (f) { return fileInfo(f.rel, f.text, project.resources); });
      return true;
    }
    var info = fileInfo(rel, text, project.resources), i = project.files.findIndex(function (f) { return f.rel === rel; });
    if (i >= 0) project.files[i] = info; else project.files.push(info);
    return true;
  }

  /* True when index is in code, not inside a comment or a string. */
  function inCode(file, index) { var c = file.masked[index]; return c !== undefined && (c !== " " || file.text[index] === " "); }

  /* Finds string literal arguments: matches the first quoted argument after the call. */
  var STR = "\\s*\\(?\\s*(['\"])((?:\\\\.|(?!\\1)[^\\\\\\n])*)\\1";

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  root.DRLua = { stripComments: stripComments, position: position, parseManifest: parseManifest, sideFromPath: sideFromPath, loadProject: loadProject,
    update: update, inCode: inCode, resourceOf: resourceOf, dirOf: dirOf, baseName: baseName, globRe: globRe, STR: STR, escapeHtml: escapeHtml };
})(typeof window !== "undefined" ? window : globalThis);
