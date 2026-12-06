/* Commands & keybinds map: every chat command and key mapping in the project, with clashes.
   Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var S = root.DRScan;
  var overlap = function (a, b) { return a === b || a === "unknown" || b === "unknown" || a === "shared" || b === "shared"; };
  var where = function (x) { return (x.resource ? x.resource + " · " : "") + x.rel + ":" + x.line; };

  function analyze(project) {
    var commands = [], keys = [], problems = [];
    project.files.forEach(function (f) { commands = commands.concat(S.commands(f)); keys = keys.concat(S.keymaps(f)); });
    commands.forEach(function (c) {
      c.clashes = commands.filter(function (o) { return o !== c && o.name.toLowerCase() === c.name.toLowerCase() && overlap(o.side, c.side) && (o.rel !== c.rel || o.line !== c.line); });
      c.key = keys.filter(function (k) { return k.command.replace(/^[+-]/, "").toLowerCase() === c.name.replace(/^[+-]/, "").toLowerCase(); })[0] || null;
      if (c.clashes.length) problems.push({ rel: c.rel, line: c.line, column: c.column, endColumn: c.endColumn, severity: "warning", code: "command-duplicate",
        message: "/" + c.name + " is also registered in " + c.clashes.map(where).join(", ") + ". Only one of them will run." });
    });
    keys.forEach(function (k) {
      k.clashes = k.key ? keys.filter(function (o) { return o !== k && o.key === k.key && o.mapper === k.mapper && o.command.replace(/^[+-]/, "") !== k.command.replace(/^[+-]/, ""); }) : [];
      if (k.clashes.length) problems.push({ rel: k.rel, line: k.line, column: k.column, endColumn: k.endColumn, severity: "warning", code: "key-clash",
        message: "Default key " + k.key + (k.mapper !== "keyboard" ? " (" + k.mapper + ")" : "") + " is also used by " + k.clashes.map(function (o) { return o.command + " (" + where(o) + ")"; }).join(", ") + "." });
      k.missing = k.via === "RegisterKeyMapping" && !commands.some(function (c) { return c.name.replace(/^[+-]/, "").toLowerCase() === k.command.replace(/^[+-]/, "").toLowerCase(); });
      if (k.missing) problems.push({ rel: k.rel, line: k.line, column: k.column, endColumn: k.endColumn, severity: "info", code: "key-no-command",
        message: "No RegisterCommand('" + k.command + "') found in this project for this key mapping." });
    });
    commands.sort(function (a, b) { return a.name.localeCompare(b.name); });
    keys.sort(function (a, b) { return (a.key || "~").localeCompare(b.key || "~") || a.command.localeCompare(b.command); });
    return { commands: commands, keys: keys, problems: problems };
  }
  root.CommandsMap = { analyze: analyze };
})(typeof window !== "undefined" ? window : globalThis);
