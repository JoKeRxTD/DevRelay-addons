/* Resource docs: builds a README section for one FiveM resource. Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;
  var START = "<!-- devrelay-docs:start -->", END = "<!-- devrelay-docs:end -->";
  var BUILTIN = /^(onResourceStart|onResourceStop|onClientResourceStart|onClientResourceStop|onServerResourceStart|onServerResourceStop|playerDropped|playerConnecting|playerJoining|gameEventTriggered|populationPedCreating|entityCreated|entityCreating|entityRemoved|esx:playerLoaded|QBCore:Client:OnPlayerLoaded|QBCore:Server:OnPlayerLoaded|QBCore:Client:OnPlayerUnload|ox:playerLoaded|ox:playerLogout)$/;

  var cell = function (s) { return String(s == null ? "" : s).replace(/\|/g, "\\|").replace(/\n/g, " "); };
  var code = function (s) { return "`" + String(s).replace(/`/g, "'") + "`"; };
  function table(head, rows) {
    if (!rows.length) return "";
    return "| " + head.join(" | ") + " |\n|" + head.map(function () { return "---"; }).join("|") + "|\n" + rows.map(function (r) { return "| " + r.map(cell).join(" | ") + " |"; }).join("\n") + "\n";
  }
  function uniq(list, key) { var seen = {}; return list.filter(function (x) { var k = key(x); if (seen[k]) return false; seen[k] = 1; return true; }); }
  var at = function (x, dir) { return code((dir ? x.rel.slice(dir.length + 1) : x.rel) + ":" + x.line); };
  var sideName = function (s) { return s === "unknown" ? "?" : s; };

  /* Top-level Config.Key = value lines, with a short value for simple literals. */
  function configKeys(files) {
    var out = [];
    files.forEach(function (f) {
      if (!/config/i.test(L.baseName(f.rel))) return;
      var re = /^(Config(?:\.[A-Za-z_]\w*)+)\s*=\s*(.*)$/gm, m;
      while ((m = re.exec(f.code))) {
        var v = m[2].trim(), shown;
        if (/^(['"]).*\1,?$/.test(v) || /^-?\d+(\.\d+)?,?$/.test(v) || /^(true|false|nil),?$/.test(v)) shown = code(v.replace(/,$/, ""));
        else if (/^\{/.test(v)) shown = /\}\s*,?$/.test(v) && v.length < 60 ? code(v) : "table";
        else if (/^function\b/.test(v)) shown = "function";
        else shown = v.length < 50 ? code(v) : "…";
        out.push({ key: m[1], value: shown, rel: f.rel, line: L.position(f.text, m.index).line });
      }
    });
    return uniq(out, function (x) { return x.key; });
  }

  function detectDeps(manifest, files, used) {
    var deps = {}, add = function (name, why) { if (!deps[name]) deps[name] = why; };
    (manifest.dependencies || []).forEach(function (d) { add(d.replace(/^\/?/, ""), "listed in fxmanifest"); });
    [].concat(manifest.shared, manifest.client, manifest.server).forEach(function (s) { var m = /^@([\w-]+)\//.exec(s || ""); if (m) add(m[1], "loads " + s); });
    var all = files.map(function (f) { return f.code; }).join("\n");
    if (/\bMySQL\.\w/.test(all)) add("oxmysql", "uses MySQL.*");
    if (/\bQBCore\b|\bQBX\b/.test(all)) add(/\bQBX\b/.test(all) ? "qbx_core" : "qb-core", "uses the QBCore object");
    if (/\bESX\b/.test(all)) add("es_extended", "uses the ESX object");
    if (/\blib\.\w/.test(all)) add("ox_lib", "uses lib.*");
    used.forEach(function (u) { add(u.resource, "uses exports." + u.resource); });
    return Object.keys(deps).sort().map(function (k) { return [code(k), deps[k]]; });
  }

  /* resource: { name, dir, manifest }, files: DRLua file infos in that resource. */
  function generate(resource, files, date) {
    var m = resource.manifest, f = m.fields, dir = resource.dir, parts = [];
    var cmds = [], keys = [], on = [], sends = [], defs = [], used = [];
    files.forEach(function (file) {
      cmds = cmds.concat(S.commands(file)); keys = keys.concat(S.keymaps(file));
      var ev = S.events(file); on = on.concat(ev.on); sends = sends.concat(ev.sends);
      var ex = S.exports(file); defs = defs.concat(ex.defined); used = used.concat(ex.used.filter(function (u) { return u.resource !== resource.name; }));
    });
    var callbacks = [];
    files.forEach(function (file) {
      var cb = function (via, side) { return function (a) { var n = S.str(a[0]); return n && { name: n, via: via, side: side || file.side }; }; };
      callbacks = callbacks.concat(S.calls(file, /\blib\.callback\.register/, cb("ox_lib")),
        S.calls(file, /\b[\w.]*Functions\.CreateCallback/, cb("QBCore", "server")),
        S.calls(file, /\bESX\.RegisterServerCallback/, cb("ESX", "server")));
    });

    parts.push(START);
    parts.push("<!-- Made by the DevRelay Resource docs addon" + (date ? " on " + date : "") + ". Everything between these markers is replaced when you generate again; write your own notes outside them. -->\n");
    var info = [];
    if (f.description) info.push(["Description", f.description]);
    if (f.version) info.push(["Version", f.version]);
    if (f.author) info.push(["Author", f.author]);
    if (f.fx_version) info.push(["fx_version", code(f.fx_version)]);
    var games = f.games || f.game;
    if (games) info.push(["Game", [].concat(games).join(", ")]);
    if (f.lua54) info.push(["Lua 5.4", f.lua54]);
    if (f.ui_page) info.push(["UI page", code(f.ui_page)]);
    info.push(["Lua files", files.length + " (" + ["client", "server", "shared"].map(function (s) { return files.filter(function (x) { return x.side === s; }).length + " " + s; }).join(", ") + ")"]);
    parts.push("## Overview\n\n" + table(["Field", "Value"], info));

    var deps = detectDeps(m, files, used);
    if (deps.length) parts.push("## Dependencies\n\n" + table(["Resource", "Why"], deps));

    var expRows = uniq(defs, function (x) { return x.name + x.side; }).map(function (x) { return [code(x.name), sideName(x.side), at(x, dir)]; });
    (m.exports || []).forEach(function (n) { if (!defs.some(function (d) { return d.name === n; })) expRows.push([code(n), "client", "fxmanifest"]); });
    (m.serverExports || []).forEach(function (n) { if (!defs.some(function (d) { return d.name === n; })) expRows.push([code(n), "server", "fxmanifest"]); });
    if (expRows.length) parts.push("## Exports\n\nUse from another resource with `exports['" + resource.name + "']:name(...)`.\n\n" + table(["Export", "Side", "Defined in"], expRows));

    var cmdRows = uniq(cmds, function (x) { return x.name + x.side; }).map(function (c) {
      var k = keys.filter(function (k) { return k.command.replace(/^[+-]/, "") === c.name; })[0];
      return [code("/" + c.name), sideName(c.side), c.restricted ? "Yes" : "", c.help || (k ? k.description : ""), k && k.key ? code(k.key) : "", at(c, dir)];
    });
    if (cmdRows.length) parts.push("## Commands\n\n" + table(["Command", "Side", "Restricted", "Help", "Default key", "Defined in"], cmdRows));
    var keyOnly = keys.filter(function (k) { return !cmds.some(function (c) { return c.name === k.command.replace(/^[+-]/, ""); }); });
    if (keyOnly.length) parts.push("## Key mappings\n\n" + table(["Command", "Description", "Default key", "Defined in"], keyOnly.map(function (k) { return [code(k.command), k.description, k.key ? code(k.mapper === "keyboard" ? k.key : k.mapper + " " + k.key) : "", at(k, dir)]; })));

    var net = uniq(on.filter(function (e) { return !BUILTIN.test(e.name) && (e.kind === "net" || on.some(function (o) { return o.kind === "net" && o.name === e.name; })); }), function (e) { return e.name + e.side; });
    var local = uniq(on.filter(function (e) { return !BUILTIN.test(e.name) && e.kind === "handler" && !net.some(function (n) { return n.name === e.name; }); }), function (e) { return e.name + e.side; });
    var evParts = [];
    if (net.length) evParts.push("### Network events it listens for\n\n" + table(["Event", "Side", "Defined in"], net.map(function (e) { return [code(e.name), sideName(e.side), at(e, dir)]; })));
    if (local.length) evParts.push("### Local event handlers\n\n" + table(["Event", "Side", "Defined in"], local.map(function (e) { return [code(e.name), sideName(e.side), at(e, dir)]; })));
    var out = uniq(sends.filter(function (s) { return !on.some(function (o) { return o.name === s.name; }) && !BUILTIN.test(s.name); }), function (s) { return s.name + s.to; });
    if (out.length) evParts.push("### Events it sends to other resources\n\n" + table(["Event", "To", "From"], out.map(function (s) { return [code(s.name), s.to, at(s, dir)]; })));
    if (evParts.length) parts.push("## Events\n\n" + evParts.join("\n"));

    if (callbacks.length) parts.push("## Callbacks\n\n" + table(["Callback", "Framework", "Side", "Defined in"], uniq(callbacks, function (c) { return c.via + c.name; }).map(function (c) { return [code(c.name), c.via, sideName(c.side), at(c, dir)]; })));

    var cfg = configKeys(files);
    if (cfg.length) parts.push("## Config\n\n" + table(["Option", "Default", "In"], cfg.slice(0, 150).map(function (c) { return [code(c.key), c.value, at(c, dir)]; })) + (cfg.length > 150 ? "\n…and " + (cfg.length - 150) + " more.\n" : ""));

    var scripts = [["Shared", m.shared], ["Client", m.client], ["Server", m.server]].filter(function (x) { return x[1].length; });
    if (scripts.length) parts.push("## Scripts (fxmanifest)\n\n" + scripts.map(function (x) { return "- **" + x[0] + ":** " + x[1].map(code).join(", "); }).join("\n") + "\n");
    parts.push(END);
    return parts.join("\n");
  }

  /* Puts the block into an existing README (between the markers, or at the end) or a new one. */
  function merge(existing, block, resource) {
    if (existing == null) return "# " + resource.name + "\n\n" + (resource.manifest.fields.description ? resource.manifest.fields.description + "\n\n" : "") + block + "\n";
    var a = existing.indexOf(START), b = existing.indexOf(END);
    if (a >= 0 && b > a) return existing.slice(0, a) + block + existing.slice(b + END.length);
    return existing.replace(/\s*$/, "") + "\n\n" + block + "\n";
  }

  root.ResourceDocs = { generate: generate, merge: merge, START: START, END: END };
})(typeof window !== "undefined" ? window : globalThis);
