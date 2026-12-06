/* Shared helpers for addons that add files to a resource: find the resource a command is for,
   edit its fxmanifest.lua and write files. Needs devrelay with files.read and files.write;
   creating missing folders also needs the terminal permission (and Node.js on PATH). */
(function (root) {
  "use strict";
  var dirOf = function (rel) { var i = rel.lastIndexOf("/"); return i < 0 ? "" : rel.slice(0, i); };
  var join = function (a, b) { return a ? a + "/" + b : b; };

  /* The resource folder for a command: the clicked Explorer item, else the active file.
     Returns { dir, name, manifest } or throws a message for the user. */
  async function pickResource(context) {
    var manifests = (await devrelay.files.list("fxmanifest.lua")).filter(function (f) { return /(^|\/)fxmanifest\.lua$/i.test(f); });
    var dirs = manifests.map(dirOf);
    var start = context && context.rel ? (context.folder ? context.rel : dirOf(context.rel)) : null;
    if (start == null) { var a = await devrelay.getActiveFile().catch(function () { return null; }); if (a && a.rel) start = dirOf(a.rel); }
    for (var d = start; d != null; d = d ? dirOf(d) : null) {
      var i = dirs.indexOf(d);
      if (i >= 0) return { dir: d, name: d ? d.split("/").pop() : "resource", manifest: manifests[i] };
      if (!d) break;
    }
    if (dirs.length === 1) return { dir: dirs[0], name: dirs[0] ? dirs[0].split("/").pop() : "resource", manifest: manifests[0] };
    throw Error(dirs.length ? "Right-click a resource folder (one with fxmanifest.lua) in the Explorer, or open a file in it, and try again." : "No fxmanifest.lua found in this project.");
  }

  async function exists(rel) {
    var name = rel.split("/").pop().toLowerCase();
    return (await devrelay.files.list(name)).some(function (f) { return f.toLowerCase() === rel.toLowerCase(); });
  }
  async function anyExist(rels) {
    var out = [];
    for (var i = 0; i < rels.length; i++) if (await exists(rels[i])) out.push(rels[i]);
    return out;
  }

  /* Writes files ([{ rel, text }]). Folders that don't exist are made with one terminal command
     (DevRelay asks before running it), then the remaining files are written. */
  async function writeFiles(files) {
    var pending = [];
    for (var i = 0; i < files.length; i++) {
      try { await devrelay.files.write(files[i].rel, files[i].text); }
      catch (e) { if (/exist|folder|ENOENT/i.test(String(e && e.message || e))) pending.push(files[i]); else throw e; }
    }
    if (!pending.length) return files.length;
    var dirs = [];
    pending.forEach(function (f) { var d = dirOf(f.rel); if (d && dirs.indexOf(d) < 0) dirs.push(d); });
    if (dirs.some(function (d) { return /['"`$\\]/.test(d); })) throw Error("Can't make folders whose names contain quotes, $ or \\: " + dirs.join(", "));
    devrelay.notify("Making " + dirs.length + " folder" + (dirs.length === 1 ? "" : "s") + " with Node.js in the terminal…");
    await devrelay.runInTerminal('node -e "for (const d of ' + JSON.stringify(dirs).replace(/"/g, "'") + ") require('fs').mkdirSync(d, { recursive: true })\"");
    for (var tries = 0; pending.length && tries < 60; tries++) {
      await new Promise(function (r) { setTimeout(r, 500); });
      var still = [];
      for (var k = 0; k < pending.length; k++) {
        try { await devrelay.files.write(pending[k].rel, pending[k].text); }
        catch (e) { if (/exist|folder|ENOENT/i.test(String(e && e.message || e))) still.push(pending[k]); else throw e; }
      }
      pending = still;
    }
    if (pending.length) throw Error("These folders could not be made: " + dirs.join(", ") + ". Is Node.js installed? Make them and run the command again.");
    return files.length;
  }

  /* fxmanifest.lua edits. */
  var SCRIPT_LINE = /^[ \t]*(shared_scripts?|client_scripts?|server_scripts?)\b/m;
  /* Inserts lines before the first *_script(s) entry (or at the end). */
  function insertBeforeScripts(text, lines) {
    var m = SCRIPT_LINE.exec(text), block = lines.join("\n") + "\n";
    if (!m) return text.replace(/\s*$/, "\n\n") + block;
    return text.slice(0, m.index) + block + "\n" + text.slice(m.index);
  }
  /* Adds entries to the files { … } block, or adds the block. */
  function addFiles(text, entries) {
    var m = /^([ \t]*)files\s*\{/m.exec(text);
    if (m) {
      var at = m.index + m[0].length;
      return text.slice(0, at) + entries.map(function (e) { return "\n    '" + e + "',"; }).join("") + text.slice(at);
    }
    return text.replace(/\s*$/, "\n\n") + "files {\n" + entries.map(function (e) { return "    '" + e + "',\n"; }).join("") + "}\n";
  }
  /* Adds a script to client_scripts { … } (at the end), else a client_script line at the end. */
  function addScript(text, kind, rel) {
    var re = new RegExp("^[ \\t]*" + kind + "s\\s*\\{", "m"), m = re.exec(text);
    if (m) {
      var depth = 0, i = m.index + m[0].length - 1;
      for (; i < text.length; i++) { if (text[i] === "{") depth++; else if (text[i] === "}" && --depth === 0) break; }
      var before = text.slice(0, i).replace(/\s*$/, ""), sep = /[,{]$/.test(before) ? "" : ",";
      return before + sep + "\n    '" + rel + "',\n" + text.slice(i);
    }
    return text.replace(/\s*$/, "\n") + kind + " '" + rel + "'\n";
  }
  function hasEntry(text, rel) { return text.indexOf("'" + rel + "'") >= 0 || text.indexOf('"' + rel + '"') >= 0; }

  root.DRWriter = { pickResource: pickResource, exists: exists, anyExist: anyExist, writeFiles: writeFiles, insertBeforeScripts: insertBeforeScripts, addFiles: addFiles, addScript: addScript, hasEntry: hasEntry, join: join, dirOf: dirOf };
})(typeof window !== "undefined" ? window : globalThis);
