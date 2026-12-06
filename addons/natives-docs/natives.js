/* Natives docs: loads natives.json (signatures of the CFX and GTA V natives) and answers lookups
   by Lua name or hash. GTA descriptions are loaded on demand from alloc8or/gta5-nativedb-data. */
(function (root) {
  "use strict";
  var GTA_URL = "https://raw.githubusercontent.com/alloc8or/gta5-nativedb-data/master/natives.json";
  var SIDE = { c: "client", s: "server", b: "client and server" };
  var norm = function (h) { return "0x" + String(h).replace(/^0x/i, "").toUpperCase(); };
  var db = null, loading = null, comments = null, commentsLoading = null;

  /* GET_ENTITY_COORDS → GetEntityCoords; unnamed _0x1234 → N_0x1234. */
  function luaName(name) {
    if (/^_?0x[0-9A-F]+$/i.test(name)) return "N_" + name.replace(/^_/, "").toLowerCase();
    return name.replace(/^_+/, "").toLowerCase().split("_").map(function (w) { return w ? w[0].toUpperCase() + w.slice(1) : ""; }).join("");
  }
  function load() {
    if (db) return Promise.resolve(db);
    /* natives-data.js sets self.NATIVES_DATA. It is loaded as a script: plugin pages are sandboxed and can't fetch() their own files. */
    if (!loading) loading = new Promise(function (resolve, reject) {
      if (root.NATIVES_DATA) return resolve(root.NATIVES_DATA);
      var s = document.createElement("script");
      s.src = "/natives-data.js";
      s.onload = function () { root.NATIVES_DATA ? resolve(root.NATIVES_DATA) : reject(Error("natives-data.js did not load")); };
      s.onerror = function () { reject(Error("Could not load natives-data.js")); };
      (document.head || document.documentElement).appendChild(s);
    }).then(function (data) {
      var byName = Object.create(null), byHash = Object.create(null), list = [];
      data.natives.forEach(function (n) {
        var x = { name: n[0], lua: luaName(n[0]), ns: n[1], hash: n[2], params: n[3], ret: n[4], side: n[5] };
        (byName[x.lua] = byName[x.lua] || []).push(x);
        byHash[norm(x.hash)] = x;
        list.push(x);
      });
      db = { byName: byName, byHash: byHash, list: list, generated: data.generated };
      return db;
    }).catch(function (e) { loading = null; throw e; });
    return loading;
  }
  /* Where a name can run: "c", "s" or "b", from every native with that Lua name. */
  function sideOf(entries) {
    var c = false, s = false;
    entries.forEach(function (x) { if (x.side !== "s") c = true; if (x.side !== "c") s = true; });
    return c && s ? "b" : s ? "s" : "c";
  }
  function find(word) {
    if (!db || !word) return null;
    var m = /^N_(0x[0-9a-f]+)$/i.exec(word) || /^(0x[0-9a-f]{8,16})$/i.exec(word);
    if (m) { var h = db.byHash[norm(m[1])]; return h ? [h] : null; }
    return db.byName[word] || null;
  }
  function loadComments() {
    if (comments) return Promise.resolve(comments);
    if (!commentsLoading) commentsLoading = fetch(GTA_URL).then(function (r) { if (!r.ok) throw Error("HTTP " + r.status); return r.json(); }).then(function (data) {
      var out = Object.create(null);
      Object.keys(data).forEach(function (ns) { Object.keys(data[ns]).forEach(function (h) { var c = data[ns][h].comment; if (c) out[norm(h)] = c; }); });
      return (comments = out);
    }).catch(function (e) { commentsLoading = null; throw e; });
    return commentsLoading;
  }
  function signature(x) { return x.ret + " " + x.lua + "(" + x.params + ")"; }
  function docsUrl(x) { return "https://docs.fivem.net/natives/?_" + x.hash; }
  function markdown(entries, withComments) {
    return entries.map(function (x) {
      var c = withComments && comments && comments[norm(x.hash)];
      if (c && c.length > 1500) c = c.slice(0, 1500) + "…";
      return "**" + x.lua + "** · " + SIDE[x.side] + " · " + x.ns + "\n\n```lua\n" + signature(x) + "\n```" +
        (c ? "\n\n" + c : "") + "\n\n`" + x.name + "` · `" + x.hash + "` · [Docs](" + docsUrl(x) + ")";
    }).join("\n\n---\n\n");
  }
  function search(q, side, limit) {
    if (!db) return [];
    q = (q || "").trim().toLowerCase().replace(/[\s_]/g, "");
    var starts = [], has = [];
    for (var i = 0; i < db.list.length; i++) {
      var x = db.list[i];
      if (side && x.side !== side && x.side !== "b") continue;
      var n = x.lua.toLowerCase();
      if (!q || n.indexOf(q) === 0 || x.hash.toLowerCase() === q) starts.push(x);
      else if (n.indexOf(q) > 0 || x.ns.toLowerCase() === q) has.push(x);
      if (starts.length >= (limit || 100)) break;
    }
    return starts.concat(has).slice(0, limit || 100);
  }

  /* Problems: client-only natives in server files and server-only natives in client files. */
  function analyze(project, settings) {
    settings = settings || {};
    var problems = [], own = Object.create(null), L = root.DRLua;
    if (db && settings.sideCheck !== false) {
      project.files.forEach(function (f) {
        var re = /(?:^|[^\w.:])(?:local\s+)?function\s+([A-Z]\w*)\s*\(|(?:^|[^\w.:])([A-Z]\w*)\s*=\s*function\b/g, m;
        while ((m = re.exec(f.code))) own[m[1] || m[2]] = 1;
      });
      project.files.forEach(function (f) {
        if (f.side !== "client" && f.side !== "server") return;
        var re = /(^|[^\w.:])([A-Z][A-Za-z0-9]+|N_0x[0-9a-fA-F]+)\s*\(/g, m, seen = {};
        while ((m = re.exec(f.code))) {
          var name = m[2], at = m.index + m[1].length;
          if (own[name] || !L.inCode(f, at) || /function\s+$/.test(f.code.slice(Math.max(0, at - 12), at))) continue;
          var e = find(name);
          if (!e) continue;
          var s = sideOf(e);
          if (s === "b" || (s === "c") === (f.side === "client")) continue;
          var key = name + ":" + f.side;
          if (seen[key] > 2) continue;
          seen[key] = (seen[key] || 0) + 1;
          var pos = L.position(f.text, at);
          problems.push({ rel: f.rel, line: pos.line, column: pos.column, endColumn: pos.column + name.length, severity: "warning", code: "native-side",
            message: name + " is a " + (s === "c" ? "client" : "server") + " native and does not exist in " + f.side + " scripts." });
        }
      });
    }
    return {
      problems: problems,
      status: { text: "Natives" + (problems.length ? ": " + problems.length + " ⚠" : ""), tooltip: (db ? db.list.length + " natives loaded. " : "") + (problems.length ? problems.length + " natives used on the wrong side (see Problems)." : "No natives used on the wrong side."), command: "rescan" },
    };
  }

  root.Natives = { load: load, find: find, sideOf: sideOf, markdown: markdown, search: search, signature: signature, docsUrl: docsUrl, luaName: luaName, loadComments: loadComments, analyze: analyze, SIDE: SIDE };
})(typeof window !== "undefined" ? window : globalThis);
