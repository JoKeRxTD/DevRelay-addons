/* Callback matcher: pairs callback registrations with the code that triggers them.
   Frameworks: ox_lib (lib.callback), QBCore and ESX. Needs DRLua (lua.js). */
(function (root) {
  "use strict";
  var L = root.DRLua;
  var FAMILY = { ox: "ox_lib", qb: "QBCore", esx: "ESX" };
  var Q = "\\s*\\(\\s*(['\"])((?:\\\\.|(?!\\1)[^\\\\\\n])*)\\1";
  /* side: where the callback runs. "file" = the side of the file it is in. */
  var REGISTER = [
    { family: "ox", re: "\\blib\\.callback\\.register" + Q, side: "file" },
    { family: "qb", re: "\\b[\\w.]*Functions\\.CreateCallback" + Q, side: "server" },
    { family: "qb", re: "\\b[\\w.]*Functions\\.CreateClientCallback" + Q, side: "client" },
    { family: "esx", re: "\\bESX\\.RegisterServerCallback" + Q, side: "server" },
    { family: "esx", re: "\\bESX\\.RegisterClientCallback" + Q, side: "client" },
  ];
  /* target: which side the callback must be registered on. "other" = the opposite of this file. */
  var TRIGGER = [
    { family: "ox", re: "\\blib\\.callback\\.await" + Q, target: "other" },
    { family: "ox", re: "\\blib\\.callback(?!\\.)" + Q, target: "other" },
    { family: "qb", re: "\\b[\\w.]*Functions\\.TriggerCallback" + Q, target: "server" },
    { family: "qb", re: "\\b[\\w.]*Functions\\.TriggerClientCallback" + Q, target: "client" },
    { family: "esx", re: "\\bESX\\.TriggerServerCallback" + Q, target: "server" },
    { family: "esx", re: "\\bESX\\.TriggerClientCallback" + Q, target: "client" },
  ];
  var other = function (side) { return side === "client" ? "server" : side === "server" ? "client" : "any"; };

  function find(file, rules, out, kind) {
    rules.forEach(function (rule) {
      var re = new RegExp(rule.re, "g"), m;
      while ((m = re.exec(file.code))) {
        if (!L.inCode(file, m.index)) continue;
        var name = m[2], start = m.index + m[0].length - name.length - 1, pos = L.position(file.text, start);
        var side = kind === "register" ? (rule.side === "file" ? file.side : rule.side) : (rule.target === "other" ? other(file.side) : rule.target);
        out.push({ kind: kind, family: rule.family, name: name, side: side === "unknown" || side === "shared" ? "any" : side,
          rel: file.rel, line: pos.line, column: pos.column, endColumn: pos.column + name.length, resource: file.resource, fileSide: file.side });
      }
    });
  }

  function distance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d[i] = [i];
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  var sideOk = function (want, have) { return want === "any" || have === "any" || want === have; };

  function analyze(project) {
    var refs = [];
    project.files.forEach(function (f) { find(f, REGISTER, refs, "register"); find(f, TRIGGER, refs, "trigger"); });
    var groups = {};
    refs.forEach(function (r) {
      var key = r.family + ":" + r.name;
      (groups[key] = groups[key] || { key: key, family: r.family, framework: FAMILY[r.family], name: r.name, registers: [], triggers: [] })[r.kind === "register" ? "registers" : "triggers"].push(r);
    });
    var problems = [], list = Object.keys(groups).sort().map(function (k) { return groups[k]; });
    var registered = list.filter(function (g) { return g.registers.length; });
    list.forEach(function (g) {
      g.problems = [];
      g.triggers.forEach(function (t) {
        var match = g.registers.some(function (r) { return sideOk(t.side, r.side); });
        if (match) return;
        var where = t.side === "any" ? "" : " on the " + t.side;
        var near = registered.filter(function (o) { return o.family === g.family && o !== g && distance(o.name, g.name) <= 2; })[0];
        var msg = g.registers.length
          ? '"' + g.name + '" is registered, but not' + where + " (it is registered on the " + g.registers[0].side + ")."
          : 'No ' + FAMILY[g.family] + ' callback "' + g.name + '" is registered' + where + "." + (near ? ' Did you mean "' + near.name + '"?' : "");
        g.problems.push(msg);
        problems.push({ rel: t.rel, line: t.line, column: t.column, endColumn: t.endColumn, severity: "warning", message: msg, code: "callback-unregistered" });
      });
      g.registers.forEach(function (r) {
        if (g.triggers.some(function (t) { return sideOk(t.side, r.side); })) return;
        var msg = FAMILY[g.family] + ' callback "' + g.name + '" is never triggered in this project.';
        g.problems.push(msg);
        problems.push({ rel: r.rel, line: r.line, column: r.column, endColumn: r.endColumn, severity: "info", message: msg, code: "callback-unused" });
      });
      if (g.registers.length > 1) {
        var bySide = {};
        g.registers.forEach(function (r) { (bySide[r.side] = bySide[r.side] || []).push(r); });
        Object.keys(bySide).forEach(function (side) {
          if (bySide[side].length < 2) return;
          var msg = '"' + g.name + '" is registered ' + bySide[side].length + " times" + (side === "any" ? "" : " on the " + side) + ". Only the last one runs.";
          g.problems.push(msg);
          bySide[side].forEach(function (r) { problems.push({ rel: r.rel, line: r.line, column: r.column, endColumn: r.endColumn, severity: "warning", message: msg, code: "callback-duplicate" }); });
        });
      }
    });
    return { callbacks: list, problems: problems };
  }
  root.CallbackMatcher = { analyze: analyze };
})(typeof window !== "undefined" ? window : globalThis);
