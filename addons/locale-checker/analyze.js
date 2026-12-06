/* Locale checker: compares the locale keys code uses with the keys each language file defines.
   Supports ESX (Locales['en'] = { … }), QBCore (local Translations = { … }, Lang:t('a.b')) and
   ox_lib (locales/*.json, locale('key')). Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;
  var LOCALE_DIR = /(^|\/)(locales?|lang|languages|translations)\//i;
  var USE = /(?:^|[^\w.:])(_U|_|TranslateCap|Translate|locale|Lang\s*:\s*t|lang\s*:\s*t|Lang\s*\.\s*t)\s*\(\s*/g;

  function flatten(table, prefix, out, code, file) {
    table.entries.forEach(function (e) {
      if (e.key == null) return;
      var key = prefix ? prefix + "." + e.key : e.key;
      if (e.table) flatten(e.table, key, out, code, file);
      else out[key] = L.position(file, e.index).line;
    });
    return out;
  }
  /* Keys defined in a Lua locale file: { lang, keys: { key: line } }. */
  function luaLocale(rel, text) {
    var code = L.stripComments(text), m, lang = L.baseName(rel).replace(/\.lua$/i, "");
    if ((m = /\bLocales\s*\[\s*(['"])(\w+)\1\s*\]\s*=\s*\{/.exec(code))) return { lang: m[2], keys: flatten(L.parseTable(code, m.index + m[0].length - 1), "", {}, code, text) };
    if ((m = /\b(?:local\s+)?(?:Translations|translations|Strings|Lang)\s*=\s*\{/.exec(code)) || (m = /\breturn\s*\{/.exec(code))) return { lang: lang, keys: flatten(L.parseTable(code, m.index + m[0].length - 1), "", {}, code, text) };
    return null;
  }
  function jsonLocale(rel, text) {
    var data;
    try { data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch (e) { return { lang: L.baseName(rel).replace(/\.json$/i, ""), keys: {}, error: "Not valid JSON" }; }
    var keys = {}, lines = text.split("\n");
    (function walk(o, prefix) {
      Object.keys(o || {}).forEach(function (k) {
        var key = prefix ? prefix + "." + k : k;
        if (o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) walk(o[k], key);
        else { var i = lines.findIndex(function (l) { return l.indexOf('"' + k + '"') >= 0; }); keys[key] = i + 1 || 1; }
      });
    })(data, "");
    return { lang: L.baseName(rel).replace(/\.json$/i, ""), keys: keys };
  }

  /* project.localeFiles: [{ rel, text }] for .json locale files, loaded by load(). */
  function analyze(project, settings) {
    settings = settings || {};
    var resources = {};
    var res = function (rel) {
      var r = L.resourceOf(rel, project.resources), key = r ? r.dir : "";
      return resources[key] = resources[key] || { name: r ? r.name : "(project)", dir: key, langs: {}, uses: [], dynamic: 0 };
    };
    project.files.forEach(function (f) {
      if (LOCALE_DIR.test(f.rel)) { var loc = luaLocale(f.rel, f.text); if (loc && Object.keys(loc.keys).length) res(f.rel).langs[loc.lang] = { rel: f.rel, keys: loc.keys }; return; }
      var re = new RegExp(USE.source, "g"), m;
      while ((m = re.exec(f.code))) {
        var start = m.index + m[0].length, open = m.index + m[0].lastIndexOf("(");
        if (!L.inCode(f, open)) continue;
        var key = S.str(S.callArgs(f.code, open)[0] || "");
        var r = res(f.rel);
        if (key == null) { if (m[1] !== "_") r.dynamic++; continue; }
        var pos = L.position(f.text, start);
        r.uses.push({ key: key, rel: f.rel, line: pos.line, column: pos.column, endColumn: pos.column + key.length + 2, side: f.side });
      }
    });
    (project.localeFiles || []).forEach(function (j) { var loc = jsonLocale(j.rel, j.text); res(j.rel).langs[loc.lang] = { rel: j.rel, keys: loc.keys, error: loc.error }; });

    var problems = [], list = [];
    Object.keys(resources).sort().forEach(function (k) {
      var r = resources[k], langs = Object.keys(r.langs).sort();
      if (!langs.length) return;
      var all = {};
      langs.forEach(function (l) { Object.keys(r.langs[l].keys).forEach(function (key) { all[key] = 1; }); });
      var allKeys = Object.keys(all), used = {};
      r.uses.forEach(function (u) { used[u.key] = 1; });
      r.unknown = r.uses.filter(function (u) { return !all[u.key]; });
      r.unknown.forEach(function (u) {
        var near = L.closest(u.key, allKeys);
        problems.push({ rel: u.rel, line: u.line, column: u.column, endColumn: u.endColumn, severity: "warning", code: "locale-missing",
          message: 'The locale key "' + u.key + '" is not in any language file of ' + r.name + "." + (near ? ' Did you mean "' + near + '"?' : "") });
      });
      r.missing = {};
      langs.forEach(function (l) {
        var lf = r.langs[l], miss = allKeys.filter(function (key) { return !(key in lf.keys); });
        r.missing[l] = miss;
        if (miss.length) problems.push({ rel: lf.rel, line: 1, column: 1, endColumn: 2, severity: "info", code: "locale-gap",
          message: l + " is missing " + miss.length + " key" + (miss.length === 1 ? "" : "s") + " other languages have: " + miss.slice(0, 8).join(", ") + (miss.length > 8 ? ", …" : "") });
      });
      r.unused = settings.flagUnused === false || r.dynamic ? [] : allKeys.filter(function (key) { return !used[key]; });
      if (r.unused.length && r.uses.length) {
        var lf0 = r.langs[langs.indexOf("en") >= 0 ? "en" : langs[0]];
        r.unused.forEach(function (key) {
          if (key in lf0.keys) problems.push({ rel: lf0.rel, line: lf0.keys[key], column: 1, endColumn: 200, severity: "info", code: "locale-unused", message: 'The locale key "' + key + '" is not used in the code of ' + r.name + "." });
        });
      }
      r.keys = allKeys.length;
      list.push(r);
    });
    var warn = problems.filter(function (p) { return p.severity === "warning"; }).length;
    return {
      resources: list, problems: problems,
      status: { text: "Locales: " + list.length + (warn ? " · " + warn + " ⚠" : ""), tooltip: list.length + " resources with locale files. " + (warn ? warn + " missing key" + (warn === 1 ? "" : "s") : "No missing keys") + " (see Problems or the Locales tab).", command: "rescan" },
    };
  }

  /* Loads JSON locale files (ox_lib) into project.localeFiles. */
  async function load(project) {
    var found = [];
    for (var q of ["locales/", "locale/", "lang/"]) found = found.concat(await L.loadFiles(devrelay, q, /\.json$/i, 300));
    var seen = {};
    project.localeFiles = found.filter(function (f) { if (seen[f.rel] || !LOCALE_DIR.test(f.rel)) return false; seen[f.rel] = 1; return true; });
  }
  function onSave(project, e) {
    if (!/\.json$/i.test(e.rel) || !LOCALE_DIR.test(e.rel)) return false;
    if (e.text == null) return "rescan";
    project.localeFiles = (project.localeFiles || []).filter(function (f) { return f.rel !== e.rel; }).concat([{ rel: e.rel, text: e.text }]);
    return true;
  }
  root.LocaleChecker = { analyze: analyze, load: load, onSave: onSave };
})(typeof window !== "undefined" ? window : globalThis);
