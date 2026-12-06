/* @include lua.js */
/* @include fivem-scan.js */
/* @include analyze.js */
(function () {
  "use strict";
  var project = null, flagged = new Set(), timer = 0;

  function report() {
    if (!project) return;
    var r = CommandsMap.analyze(project), byFile = {};
    r.problems.forEach(function (p) { (byFile[p.rel] = byFile[p.rel] || []).push(p); });
    flagged.forEach(function (rel) { if (!byFile[rel]) devrelay.clearDiagnostics(rel); });
    flagged = new Set(Object.keys(byFile));
    Object.keys(byFile).forEach(function (rel) { devrelay.setDiagnostics(rel, byFile[rel]); });
    var clashes = r.problems.filter(function (p) { return p.severity === "warning"; }).length;
    devrelay.setStatusItem("map", {
      text: "Commands " + r.commands.length + " · Keys " + r.keys.length + (clashes ? " · " + clashes + " ⚠" : ""),
      tooltip: r.commands.length + " commands and " + r.keys.length + " key mappings" + (clashes ? ", " + clashes + " clash" + (clashes === 1 ? "" : "es") + " (see Problems or the Commands tab)" : ", no clashes"),
      command: "summary",
    });
    return r;
  }
  async function scan() {
    devrelay.setStatusItem("map", { text: "Commands …", tooltip: "Commands & keybinds map is reading the project" });
    try { project = await DRLua.loadProject(devrelay); report(); }
    catch (e) { devrelay.setStatusItem("map", { text: "Commands ?", tooltip: String(e && e.message || e) }); }
  }
  devrelay.registerCommand("rescan", "Commands & keybinds: Rescan project", scan);
  devrelay.registerCommand("summary", "Commands & keybinds: Show clashes", function () {
    var r = report();
    if (!r) return devrelay.notify("The project has not been read yet.");
    var w = r.problems.filter(function (p) { return p.severity === "warning"; });
    devrelay.notify(w.length ? w.slice(0, 3).map(function (p) { return p.message; }).join(" ") + (w.length > 3 ? " …and " + (w.length - 3) + " more in Problems." : "") : "No duplicate commands or clashing keys.");
  });
  devrelay.on("save", function (e) {
    if (!project || !/\.lua$/i.test(e.rel)) return;
    if (e.text == null) return scan();
    DRLua.update(project, e.rel, e.text);
    clearTimeout(timer); timer = setTimeout(report, 300);
  });
  scan();
})();
