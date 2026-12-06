/* Items and jobs: reads the item, job and gang lists of ox_inventory, QBCore, Qbox and ESX
   (SQL), then offers completion, hovers and warnings for unknown names. Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;

  /* Functions that take an item name, with the argument to read (null = first string argument). */
  var ITEM_FN = /\b(AddItem|RemoveItem|GetItem|GetItemCount|GetItemByName|GetItemsByName|HasItem|CanCarryItem|canCarryItem|addInventoryItem|removeInventoryItem|getInventoryItem|hasItem|Search|CreateUseableItem|RegisterUsableItem|registerUsableItem)\s*\(/g;
  var SEARCH_MODES = { count: 1, slots: 1 };
  var JOB_CMP = /\b(job|gang)\s*\.\s*name\s*[=~]=\s*(['"])([\w-]+)\2|(['"])([\w-]+)\4\s*[=~]=\s*[\w.:]*\b(job|gang)\s*\.\s*name\b/g;
  var SET_JOB = /\b(SetJob|setJob|SetGang|setGang)\s*\(/g;
  var IGNORE_ITEM = /^(weapon_|ammo[-_]|money$|cash$|bank$|black_money$)/i;

  function itemFromTable(name, t) {
    var v = function (k) { return t ? L.tableValue(t, k) : null; };
    return { name: name, label: v("label") || name, weight: v("weight"), description: v("description") || "", stack: v("stack"), unique: v("unique") };
  }
  function jobFromTable(name, t) {
    var grades = [], g = t && t.entries.find(function (e) { return e.key === "grades" && e.table; });
    if (g) g.table.entries.forEach(function (e, i) {
      if (!e.table) return;
      grades.push({ grade: e.key != null ? e.key : String(i), name: L.tableValue(e.table, "name") || L.tableValue(e.table, "label") || "", payment: L.tableValue(e.table, "payment") });
    });
    return { name: name, label: (t && L.tableValue(t, "label")) || name, grades: grades, type: t ? L.tableValue(t, "type") : null };
  }

  /* The first table in a list file: Items = { … }, QBShared.Jobs = { … } or return { … }. */
  function listTable(code, words) {
    var m = new RegExp("\\b(?:" + words + ")\\s*=\\s*\\{").exec(code) || /(?:^|\n)\s*return\s*\{/.exec(code);
    return m ? L.parseTable(code, m.index + m[0].length - 1) : null;
  }
  function kindOf(rel) {
    var p = rel.toLowerCase();
    if (/(^|\/)(data|shared)\/items\.lua$/.test(p) || /(^|\/)shared\/items\/[^/]+\.lua$/.test(p)) return "items";
    if (/(^|\/)shared\/jobs\.lua$/.test(p)) return "jobs";
    if (/(^|\/)shared\/gangs\.lua$/.test(p)) return "gangs";
    return null;
  }
  function addFrom(file, kind, lists) {
    var t = listTable(file.code, kind === "items" ? "Items" : kind === "jobs" ? "Jobs" : "Gangs");
    if (!t) return;
    t.entries.forEach(function (e) {
      var name = e.key != null && !/^\d+$/.test(e.key) ? e.key : e.table ? L.tableValue(e.table, "name") : null;
      if (!name || lists[kind][name]) return;
      var x = kind === "items" ? itemFromTable(name, e.table) : jobFromTable(name, e.table);
      x.rel = file.rel; x.line = L.position(file.text, e.index).line; x.source = file.resource || L.dirOf(file.rel);
      lists[kind][name] = x;
    });
  }
  /* ESX: INSERT INTO items / jobs / job_grades in .sql files. */
  function addFromSql(file, lists) {
    var re = /INSERT\s+(?:IGNORE\s+)?INTO\s+`?(items|jobs|job_grades)`?\s*\(([^)]*)\)\s*VALUES\s*/gi, m;
    while ((m = re.exec(file.text))) {
      var table = m[1].toLowerCase(), cols = m[2].split(",").map(function (c) { return c.replace(/[`\s]/g, "").toLowerCase(); });
      var i = m.index + m[0].length, text = file.text;
      while (i < text.length) {
        while (/[\s,]/.test(text[i] || "")) i++;
        if (text[i] !== "(") break;
        var start = i, vals = [], cur = "", q = null;
        for (i++; i < text.length; i++) {
          var c = text[i];
          if (q) { if (c === "\\") { cur += text[++i]; continue; } if (c === q) { if (text[i + 1] === q) { cur += c; i++; continue; } q = null; continue; } cur += c; continue; }
          if (c === "'" || c === '"') { q = c; continue; }
          if (c === "," ) { vals.push(cur.trim()); cur = ""; continue; }
          if (c === ")") { vals.push(cur.trim()); i++; break; }
          cur += c;
        }
        var row = {}; cols.forEach(function (c, k) { row[c] = vals[k]; });
        var line = L.position(text, start).line;
        if (table === "items" && row.name && !lists.items[row.name]) lists.items[row.name] = { name: row.name, label: row.label || row.name, weight: row.weight != null ? +row.weight : null, description: "", rel: file.rel, line: line, source: "SQL" };
        if (table === "jobs" && row.name && !lists.jobs[row.name]) lists.jobs[row.name] = { name: row.name, label: row.label || row.name, grades: [], rel: file.rel, line: line, source: "SQL" };
        if (table === "job_grades" && row.job_name) {
          var j = lists.jobs[row.job_name] = lists.jobs[row.job_name] || { name: row.job_name, label: row.job_name, grades: [], rel: file.rel, line: line, source: "SQL" };
          j.grades.push({ grade: row.grade, name: row.label || row.name || "", payment: row.salary != null ? +row.salary : null });
        }
        if (text[i] === ";") break;
      }
    }
  }

  /* First string literal among the first n arguments of a call. */
  function firstString(args, n, skip) {
    for (var k = 0; k < Math.min(n, args.length); k++) { var s = S.str(args[k]); if (s != null && !(skip && skip[s])) return { value: s, arg: args[k] }; }
    return null;
  }

  function analyze(project) {
    var lists = { items: {}, jobs: {}, gangs: {} };
    project.files.forEach(function (f) { var k = kindOf(f.rel); if (k) addFrom(f, k, lists); });
    (project.sqlFiles || []).forEach(function (f) { addFromSql(f, lists); });
    var uses = { items: {}, jobs: {}, gangs: {} }, problems = [];
    var names = { items: Object.keys(lists.items), jobs: Object.keys(lists.jobs), gangs: Object.keys(lists.gangs) };
    function use(kind, name, f, index, len) {
      var pos = L.position(f.text, index), u = { rel: f.rel, line: pos.line, side: f.side };
      (uses[kind][name] = uses[kind][name] || []).push(u);
      if (lists[kind][name] || !names[kind].length) return;
      if (kind === "items" && IGNORE_ITEM.test(name)) return;
      var near = L.closest(name, names[kind]), word = kind === "items" ? "item" : kind === "jobs" ? "job" : "gang";
      problems.push({ rel: f.rel, line: pos.line, column: pos.column, endColumn: pos.column + len, severity: "warning", code: "unknown-" + word,
        message: 'There is no ' + word + ' named "' + name + '" in ' + (kind === "items" ? "the item list" : "shared/" + kind + ".lua") + "." + (near ? ' Did you mean "' + near + '"?' : "") });
    }
    project.files.forEach(function (f) {
      if (kindOf(f.rel)) return;
      var re = new RegExp(ITEM_FN.source, "g"), m;
      while ((m = re.exec(f.code))) {
        var open = m.index + m[0].length - 1;
        if (!L.inCode(f, m.index)) continue;
        var args = S.callArgs(f.code, open, 4), s = m[1] === "Search" ? firstString(args.slice(1), 2, SEARCH_MODES) : firstString(args, 2);
        if (!s) continue;
        var at = f.code.indexOf(s.arg.trim(), open);
        use("items", s.value, f, at, s.value.length + 2);
      }
      re = new RegExp(JOB_CMP.source, "g");
      while ((m = re.exec(f.code))) {
        if (!L.inCode(f, m.index)) continue;
        var kind = (m[1] || m[6]) === "gang" ? "gangs" : "jobs", name = m[3] || m[5], q = m[0].indexOf(m[2] || m[4]);
        use(kind, name, f, m.index + q, name.length + 2);
      }
      re = new RegExp(SET_JOB.source, "g");
      while ((m = re.exec(f.code))) {
        if (!L.inCode(f, m.index)) continue;
        var o = m.index + m[0].length - 1, a = S.callArgs(f.code, o, 3), s2 = firstString(a, 2);
        if (s2) use(/gang/i.test(m[1]) ? "gangs" : "jobs", s2.value, f, f.code.indexOf(s2.arg.trim(), o), s2.value.length + 2);
      }
    });
    var n = { items: names.items.length, jobs: names.jobs.length, gangs: names.gangs.length };
    return {
      lists: lists, uses: uses, problems: problems, counts: n,
      status: { text: "Items " + n.items + " · Jobs " + n.jobs + (problems.length ? " · " + problems.length + " ⚠" : ""), tooltip: n.items + " items, " + n.jobs + " jobs and " + n.gangs + " gangs found. " + (problems.length ? problems.length + " unknown names (see Problems)." : "No unknown names."), command: "rescan" },
    };
  }

  async function load(project) {
    project.sqlFiles = await L.loadFiles(devrelay, ".sql", /\.sql$/i, 200);
  }
  function onSave(project, e) {
    if (!/\.sql$/i.test(e.rel)) return false;
    if (e.text == null) return "rescan";
    project.sqlFiles = (project.sqlFiles || []).filter(function (f) { return f.rel !== e.rel; }).concat([{ rel: e.rel, text: e.text }]);
    return true;
  }

  /* What the text before the cursor asks for: { kind: "items"|"jobs", partial } or null. */
  var CTX_ITEM = [/\b(?:AddItem|RemoveItem|GetItem|GetItemCount|GetItemByName|HasItem|CanCarryItem|canCarryItem|addInventoryItem|removeInventoryItem|getInventoryItem|hasItem|Search|CreateUseableItem|RegisterUsableItem|registerUsableItem)\s*\([^)]*?(['"])([\w-]*)$/, /\b(?:item|items|itemName|requiredItem)\s*=\s*\{?[^}]*?(['"])([\w-]*)$/];
  var CTX_JOB = [/\b(?:job|gang)\s*\.\s*name\s*[=~]=\s*(['"])([\w-]*)$/, /\b(?:SetJob|setJob|SetGang|setGang)\s*\([^)]*?(['"])([\w-]*)$/, /\b(?:job|jobs|groups?|gang|gangs)\s*=\s*\{?[^}]*?(['"])([\w-]*)$/];
  function context(before) {
    var quotes = (before.match(/(['"])/g) || []).length;
    if (quotes % 2 === 0) return null;
    var m, i;
    for (i = 0; i < CTX_JOB.length; i++) if ((m = CTX_JOB[i].exec(before))) return { kind: /gang/i.test(m.input.slice(m.index, m.index + 40)) ? "gangs" : "jobs", partial: m[2] };
    for (i = 0; i < CTX_ITEM.length; i++) if ((m = CTX_ITEM[i].exec(before))) return { kind: "items", partial: m[2] };
    return null;
  }
  function itemDoc(x) {
    return "**" + x.label + "** `" + x.name + "`" + (x.weight != null ? "\n\nWeight: " + x.weight : "") + (x.description ? "\n\n" + x.description : "") + "\n\nFrom " + x.source + " (" + x.rel + ":" + x.line + ")";
  }
  function jobDoc(x) {
    return "**" + x.label + "** `" + x.name + "`" + (x.type ? " · " + x.type : "") + (x.grades.length ? "\n\n" + x.grades.map(function (g) { return "- " + g.grade + ": " + g.name + (g.payment != null ? " ($" + g.payment + ")" : ""); }).join("\n") : "") + "\n\nFrom " + x.source + " (" + x.rel + ":" + x.line + ")";
  }
  function complete(result, ctx) {
    if (!result) return [];
    var c = context(ctx.lineText.slice(0, ctx.column - 1));
    if (!c) return [];
    var kinds = c.kind === "items" ? ["items"] : c.kind === "gangs" ? ["gangs", "jobs"] : ["jobs", "gangs"], out = [];
    kinds.forEach(function (k) {
      Object.keys(result.lists[k]).forEach(function (name) {
        var x = result.lists[k][name];
        out.push({ label: name, insertText: name, detail: x.label + (k === "items" ? (x.weight != null ? " · " + x.weight : "") : k === "gangs" ? " · gang" : " · job"), documentation: k === "items" ? itemDoc(x) : jobDoc(x), kind: k === "items" ? "value" : "enumMember", replaceBefore: /-/.test(c.partial) ? c.partial.length : undefined });
      });
    });
    var low = c.partial.toLowerCase();
    out.sort(function (a, b) { return (a.label.toLowerCase().indexOf(low) === 0 ? 0 : 1) - (b.label.toLowerCase().indexOf(low) === 0 ? 0 : 1) || (a.label < b.label ? -1 : 1); });
    return out.slice(0, 200);
  }
  function hover(result, ctx) {
    if (!result) return null;
    var text = ctx.lineText, col = ctx.column - 1, re = /(['"])([\w-]+)\1/g, m;
    while ((m = re.exec(text))) {
      if (col < m.index || col > m.index + m[0].length) continue;
      var name = m[2], it = result.lists.items[name], job = result.lists.jobs[name] || result.lists.gangs[name];
      if (it && job) return { contents: itemDoc(it) + "\n\n---\n\n" + jobDoc(job) };
      if (it) return { contents: itemDoc(it) };
      if (job) return { contents: jobDoc(job) };
    }
    return null;
  }
  root.ItemsJobs = { analyze: analyze, load: load, onSave: onSave, complete: complete, hover: hover, context: context };
})(typeof window !== "undefined" ? window : globalThis);
