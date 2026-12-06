/* Event matcher: pairs TriggerServerEvent / TriggerClientEvent / TriggerEvent with the handlers
   that receive them. Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;
  var sideOk = function (want, have) { return want === "any" || have === "shared" || have === "unknown" || want === have; };

  function analyze(project, settings) {
    settings = settings || {};
    var listeners = [], triggers = [], problems = [];
    project.files.forEach(function (f) { var e = S.events(f); listeners = listeners.concat(e.on); triggers = triggers.concat(e.sends); });
    var resources = {};
    Object.keys(project.resources).forEach(function (d) { resources[project.resources[d].name.toLowerCase()] = 1; });
    var listenedNames = {};
    listeners.forEach(function (l) { listenedNames[l.name] = 1; });
    /* Events we can judge: ones this project listens for, or whose prefix is a resource in the project. */
    var ours = function (name) {
      if (S.BUILTIN_EVENTS.test(name)) return false;
      if (listenedNames[name]) return true;
      var prefix = name.split(/[:.]/)[0].toLowerCase();
      if (prefix === name.toLowerCase()) return false;
      if (S.FRAMEWORK_PREFIX.test(name) && !resources[prefix]) return false;
      return !!resources[prefix];
    };
    var groups = {};
    var group = function (name) { return groups[name] = groups[name] || { name: name, listeners: [], triggers: [], problems: [], ours: ours(name) }; };
    listeners.forEach(function (l) { group(l.name).listeners.push(l); });
    triggers.forEach(function (t) { group(t.name).triggers.push(t); });
    var names = Object.keys(listenedNames);

    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      g.triggers.forEach(function (t) {
        var target = t.to === "local" ? (t.side === "client" || t.side === "server" ? t.side : "any") : t.to;
        var onSide = g.listeners.filter(function (l) { return sideOk(target, l.side); });
        var msg = null, code = "";
        if (!onSide.length) {
          if (!g.ours) return;
          if (g.listeners.length) { msg = '"' + g.name + '" is only listened for on the ' + g.listeners[0].side + ", but this sends it to the " + (target === "any" ? "same side" : target) + "."; code = "event-wrong-side"; }
          else { var near = L.closest(g.name, names); msg = 'Nothing in this project listens for "' + g.name + '".' + (near ? ' Did you mean "' + near + '"?' : ""); code = "event-no-listener"; }
        } else if (t.to !== "local" && !onSide.some(function (l) { return l.kind === "net"; })) {
          msg = '"' + g.name + '" is only listened for with AddEventHandler. Add RegisterNetEvent("' + g.name + '") so it can arrive from the ' + (t.to === "server" ? "client" : "server") + "."; code = "event-not-net";
        }
        if (!msg) return;
        g.problems.push(msg);
        problems.push({ rel: t.rel, line: t.line, column: t.column, endColumn: t.endColumn, severity: "warning", message: msg, code: code });
      });
      if (settings.flagUnused !== false && g.ours) g.listeners.forEach(function (l) {
        if (l.kind !== "net" || g.triggers.length) return;
        var msg = 'Nothing in this project triggers "' + g.name + '".';
        if (g.problems.indexOf(msg) < 0) g.problems.push(msg);
        problems.push({ rel: l.rel, line: l.line, column: l.column, endColumn: l.endColumn, severity: "info", message: msg, code: "event-unused" });
      });
    });
    var list = Object.keys(groups).sort().map(function (k) { return groups[k]; });
    var warn = problems.filter(function (p) { return p.severity === "warning"; }).length;
    return {
      events: list, problems: problems,
      status: { text: "Events: " + list.length + (warn ? " · " + warn + " ⚠" : ""), tooltip: list.length + " events, " + (warn ? warn + " problem" + (warn === 1 ? "" : "s") + " (see Problems or the Events tab)" : "no problems") + (project.truncated ? ". Only the first 1500 Lua files were read." : ""), command: "rescan" },
    };
  }
  root.EventMatcher = { analyze: analyze };
})(typeof window !== "undefined" ? window : globalThis);
