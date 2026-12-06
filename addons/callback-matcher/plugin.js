/* @include lua.js */
/* @include analyze.js */
(function () {
  "use strict";
  var project = null, flagged = new Set(), timer = 0, loading = null;

  async function load() {
    devrelay.setStatusItem("callbacks", { text: "Callbacks: …", tooltip: "Callback matcher is reading the project" });
    project = await DRLua.loadProject(devrelay);
    await report();
  }
  function scan() { loading = load().catch(function (e) { devrelay.setStatusItem("callbacks", { text: "Callbacks: ?", tooltip: String(e && e.message || e) }); }).finally(function () { loading = null; }); return loading; }

  async function report() {
    if (!project) return;
    var settings = await devrelay.getSettings();
    var result = CallbackMatcher.analyze(project), byFile = {};
    result.problems.forEach(function (p) {
      if (p.code === "callback-unused" && !settings.showUnused) return;
      (byFile[p.rel] = byFile[p.rel] || []).push(p);
    });
    flagged.forEach(function (rel) { if (!byFile[rel]) devrelay.clearDiagnostics(rel); });
    flagged = new Set(Object.keys(byFile));
    Object.keys(byFile).forEach(function (rel) { devrelay.setDiagnostics(rel, byFile[rel]); });
    var missing = result.problems.filter(function (p) { return p.code !== "callback-unused"; }).length;
    devrelay.setStatusItem("callbacks", {
      text: "Callbacks: " + result.callbacks.length + (missing ? " · " + missing + " ⚠" : ""),
      tooltip: result.callbacks.length + " callbacks found" + (missing ? ", " + missing + " problem" + (missing === 1 ? "" : "s") + " (see Problems or the Callbacks tab)" : ", all matched") + (project.truncated ? ". Only the first 1500 Lua files were read." : ""),
      command: "summary",
    });
  }

  devrelay.registerCommand("rescan", "Callback matcher: Rescan project", function () { return scan(); });
  devrelay.registerCommand("summary", "Callback matcher: Show summary", async function () {
    if (loading) await loading;
    if (!project) return devrelay.notify("Callback matcher has not read the project yet.");
    var r = CallbackMatcher.analyze(project), bad = r.callbacks.filter(function (c) { return c.problems.length; });
    devrelay.notify(r.callbacks.length + " callbacks. " + (bad.length ? bad.length + " need attention: " + bad.slice(0, 4).map(function (c) { return c.name; }).join(", ") + (bad.length > 4 ? "…" : "") + ". Open the Callbacks tab for details." : "Every trigger has a registration."));
  });
  devrelay.on("save", function (e) {
    if (!project || !/\.lua$/i.test(e.rel)) return;
    if (e.text == null) return scan();
    DRLua.update(project, e.rel, e.text);
    clearTimeout(timer); timer = setTimeout(report, 300);
  });
  devrelay.on("settings", function () { report(); });
  scan();
})();
