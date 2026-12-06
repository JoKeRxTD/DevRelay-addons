/* Shared runner for checker addons: reads the project, runs the addon's analyze(), shows its
   problems in Problems and its status item, and runs it again when files are saved.
   Needs DRLua (lua.js).
   opts: { id, label, analyze(project, settings) -> { problems, status }, load(project)?, onSave(project, e)? -> bool, delay? } */
(function (root) {
  "use strict";
  var L = root.DRLua;
  function errText(e) { return String(e && e.message || e); }

  function core(opts, onResult) {
    var state = { project: null, result: null }, timer = 0, loading = null;
    async function analyze() {
      if (!state.project) return null;
      var settings = await devrelay.getSettings().catch(function () { return {}; });
      state.result = await opts.analyze(state.project, settings);
      await onResult(state.result);
      return state.result;
    }
    async function load() {
      state.project = await L.loadProject(devrelay);
      if (opts.load) await opts.load(state.project);
      return analyze();
    }
    function scan() {
      if (!loading) loading = load().catch(function (e) { onResult(null, e); }).finally(function () { loading = null; });
      return loading;
    }
    devrelay.on("save", function (e) {
      if (!state.project) return;
      var changed = false;
      if (/\.lua$/i.test(e.rel)) { if (e.text == null) return scan(); changed = L.update(state.project, e.rel, e.text); }
      else if (opts.onSave) changed = opts.onSave(state.project, e);
      if (changed === "rescan") return scan();
      if (!changed) return;
      clearTimeout(timer); timer = setTimeout(analyze, 300);
    });
    devrelay.on("settings", function () { analyze(); });
    setTimeout(scan, opts.delay == null ? 200 + Math.floor(Math.random() * 800) : opts.delay);
    return { state: state, scan: scan, analyze: analyze, ready: function () { return loading || Promise.resolve(state.result); } };
  }

  /* For plugin.js: problems and status item. */
  function start(opts) {
    var flagged = new Set();
    devrelay.setStatusItem(opts.id, { text: opts.label + ": …", tooltip: opts.label + " is reading the project" });
    var r = core(opts, function (result, error) {
      if (error) return devrelay.setStatusItem(opts.id, { text: opts.label + ": ?", tooltip: errText(error) });
      var byFile = {};
      (result.problems || []).forEach(function (p) { (byFile[p.rel] = byFile[p.rel] || []).push(p); });
      flagged.forEach(function (rel) { if (!byFile[rel]) devrelay.clearDiagnostics(rel); });
      flagged = new Set(Object.keys(byFile));
      Object.keys(byFile).forEach(function (rel) { devrelay.setDiagnostics(rel, byFile[rel].slice(0, 500)); });
      if (result.status) devrelay.setStatusItem(opts.id, result.status);
    });
    devrelay.registerCommand("rescan", opts.label + ": Rescan project", r.scan);
    return r;
  }

  /* For sidebar pages: calls render(result) after each analysis, or render(null, error). */
  function page(opts) {
    return core(opts, function (result, error) { opts.render(result, error); });
  }

  /* Counts problems by severity: { error, warning, info }. */
  function counts(problems) {
    var c = { error: 0, warning: 0, info: 0 };
    (problems || []).forEach(function (p) { c[p.severity] = (c[p.severity] || 0) + 1; });
    return c;
  }

  root.DRRunner = { start: start, page: page, counts: counts };
})(typeof window !== "undefined" ? window : globalThis);
