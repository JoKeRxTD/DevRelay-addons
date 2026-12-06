/* SQL schema browser: reads CREATE TABLE and ALTER TABLE in the project's .sql files, then checks
   and completes table and column names in MySQL / oxmysql queries in Lua. Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;
  var CALL = /\b(?:MySQL\.(?:Async\.|Sync\.)?\w+(?:\.await)?|exports\s*(?:\.|\[\s*['"])(?:oxmysql|ghmattimysql|mysql-async)(?:['"]\s*\])?\s*:\s*\w+)\s*\(/g;
  var KEYWORDS = /^(select|from|where|and|or|not|null|is|in|like|between|insert|into|values|update|set|delete|join|left|right|inner|outer|on|as|order|by|group|having|limit|offset|asc|desc|distinct|count|sum|max|min|avg|now|coalesce|ifnull|case|when|then|else|end|exists|duplicate|key|replace|ignore|true|false|default|json_extract|json_unquote|json_set|json_object|concat|lower|upper|unix_timestamp|current_timestamp|date_add|date_sub|interval|day|hour|minute|second|union|all|cast|char|signed|unsigned|if)$/i;

  function unquote(n) { return n.replace(/[`"'\[\]]/g, "").split(".").pop(); }

  /* Column definitions inside CREATE TABLE ( … ). */
  function splitTop(body) {
    var parts = [], depth = 0, cur = "", q = null;
    for (var i = 0; i < body.length; i++) {
      var c = body[i];
      if (q) { cur += c; if (c === q) q = null; continue; }
      if (c === "'" || c === '"' || c === "`") { q = c; cur += c; continue; }
      if (c === "(") depth++;
      if (c === ")") depth--;
      if (c === "," && depth === 0) { parts.push(cur); cur = ""; continue; }
      cur += c;
    }
    if (cur.trim()) parts.push(cur);
    return parts;
  }
  function stripSqlComments(text) {
    return text.replace(/\/\*[\s\S]*?\*\//g, function (m) { return m.replace(/[^\n]/g, " "); }).replace(/(--|#)[^\n]*/g, function (m) { return " ".repeat(m.length); });
  }
  function parseSql(file, tables) {
    var text = stripSqlComments(file.text), re = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"\w.]+)\s*\(/gi, m;
    while ((m = re.exec(text))) {
      var name = unquote(m[1]), open = m.index + m[0].length - 1, depth = 0, i = open;
      for (; i < text.length; i++) { if (text[i] === "(") depth++; else if (text[i] === ")" && --depth === 0) break; }
      var t = tables[name.toLowerCase()] = tables[name.toLowerCase()] || { name: name, columns: [], rel: file.rel, line: L.position(file.text, m.index).line, keys: [] };
      var offset = open + 1;
      splitTop(text.slice(open + 1, i)).forEach(function (part) {
        var def = part.trim(), at = offset + part.indexOf(def);
        offset += part.length + 1;
        var k = /^(PRIMARY\s+KEY|UNIQUE(?:\s+KEY|\s+INDEX)?|KEY|INDEX|CONSTRAINT|FOREIGN\s+KEY|FULLTEXT|CHECK)\b/i.exec(def);
        if (k) { if (/^PRIMARY/i.test(k[1])) t.keys.push(def.replace(/\s+/g, " ")); return; }
        var c = /^([`"]?)(\w+)\1\s+([\w]+(?:\s*\([^)]*\))?(?:\s+unsigned)?)/i.exec(def);
        if (!c || t.columns.some(function (x) { return x.name.toLowerCase() === c[2].toLowerCase(); })) return;
        t.columns.push({ name: c[2], type: c[3].replace(/\s+/g, " "), nullable: !/\bNOT\s+NULL\b/i.test(def), primary: /\bPRIMARY\s+KEY\b/i.test(def), auto: /\bAUTO_INCREMENT\b/i.test(def), def: (/\bDEFAULT\s+('[^']*'|\S+)/i.exec(def) || [])[1] || null, line: L.position(file.text, at).line, rel: file.rel });
      });
      re.lastIndex = i;
    }
    var alt = /ALTER\s+TABLE\s+([`"\w.]+)\s+([\s\S]*?);/gi;
    while ((m = alt.exec(text))) {
      var t2 = tables[unquote(m[1]).toLowerCase()];
      if (!t2) continue;
      var add = /\bADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([`"]?)(\w+)\1\s+(\w+(?:\s*\([^)]*\))?)/gi, a;
      while ((a = add.exec(m[2]))) {
        if (/^(INDEX|KEY|PRIMARY|UNIQUE|CONSTRAINT|FOREIGN)$/i.test(a[2])) continue;
        if (t2.columns.some(function (x) { return x.name.toLowerCase() === a[2].toLowerCase(); })) continue;
        t2.columns.push({ name: a[2], type: a[3], nullable: true, primary: false, auto: false, def: null, line: L.position(file.text, m.index).line, rel: file.rel, altered: true });
      }
    }
  }

  /* Tables a query names: [{ name, index }] (index into the query). */
  function tablesIn(q) {
    var out = [], re = /\b(FROM|JOIN|INTO|UPDATE|TABLE)\s+([`"]?)(\w+)\2/gi, m;
    while ((m = re.exec(q))) if (!KEYWORDS.test(m[3]) || m[2]) out.push({ name: m[3], index: m.index + m[0].length - m[3].length - m[2].length, kw: m[1].toUpperCase() });
    return out;
  }
  /* Column names a query uses where it is clear which table they belong to. */
  function columnsIn(q, single) {
    var out = [], m, re;
    if ((m = /\bINSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w+[`"]?\s*\(([^)]*)\)/i.exec(q))) {
      var start = m.index + m[0].indexOf("(") + 1;
      re = /([`"]?)(\w+)\1/g; var c;
      while ((c = re.exec(m[1]))) out.push({ name: c[2], index: start + c.index + c[1].length });
    }
    if (single) {
      re = /(?:\bSET\s+|,\s*|\bWHERE\s+|\bAND\s+|\bOR\s+|\bBY\s+)([`"]?)(\w+)\1\s*(?:=|<>|!=|<=|>=|<|>|\bIS\b|\bIN\b|\bLIKE\b|\bASC\b|\bDESC\b|,|$)/gi;
      while ((m = re.exec(q))) {
        if (KEYWORDS.test(m[2]) && !m[1]) continue;
        if (/^\d/.test(m[2])) continue;
        out.push({ name: m[2], index: m.index + m[0].indexOf(m[2]) });
        re.lastIndex = m.index + m[0].length - 1 > m.index ? m.index + m[0].length - 1 : m.index + 1;
      }
    }
    return out;
  }

  function analyze(project) {
    var tables = {};
    (project.sqlFiles || []).forEach(function (f) { parseSql(f, tables); });
    var names = Object.keys(tables).map(function (k) { return tables[k].name; }), problems = [], queries = 0, uses = {};
    project.files.forEach(function (f) {
      var re = new RegExp(CALL.source, "g"), m;
      while ((m = re.exec(f.code))) {
        if (!L.inCode(f, m.index)) continue;
        var open = m.index + m[0].length - 1, raw = (S.callArgs(f.code, open, 1)[0] || "");
        var lit = /^(['"])((?:\\.|(?!\1)[^\\\n])*)\1$|^\[(=*)\[([\s\S]*)\]\3\]$/.exec(raw.trim());
        if (!lit) continue;
        queries++;
        var q = lit[2] != null ? lit[2] : lit[4], qStart = f.code.indexOf(raw.trim(), open) + (lit[2] != null ? 1 : lit[3].length + 2);
        if (!names.length) continue;
        var ts = tablesIn(q), known = [];
        ts.forEach(function (t) {
          var def = tables[t.name.toLowerCase()];
          var pos = L.position(f.text, qStart + t.index);
          if (def) { known.push(def); (uses[def.name.toLowerCase()] = uses[def.name.toLowerCase()] || []).push({ rel: f.rel, line: pos.line, side: f.side }); return; }
          var near = L.closest(t.name, names);
          problems.push({ rel: f.rel, line: pos.line, column: pos.column, endColumn: pos.column + t.name.length, severity: near ? "warning" : "info", code: "sql-table",
            message: 'There is no table "' + t.name + '" in the project\'s .sql files.' + (near ? ' Did you mean "' + near + '"?' : " It may come from a resource outside this project.") });
        });
        if (ts.length !== 1 || known.length !== 1) continue;
        var t = known[0], alias = new RegExp("\\b" + t.name + "\\s+(?:AS\\s+)?(\\w+)", "i").exec(q);
        columnsIn(q, true).forEach(function (c) {
          if (t.columns.some(function (x) { return x.name.toLowerCase() === c.name.toLowerCase(); })) return;
          if (alias && alias[1].toLowerCase() === c.name.toLowerCase()) return;
          if (c.name.toLowerCase() === t.name.toLowerCase()) return;
          var near = L.closest(c.name, t.columns.map(function (x) { return x.name; })), pos = L.position(f.text, qStart + c.index);
          problems.push({ rel: f.rel, line: pos.line, column: pos.column, endColumn: pos.column + c.name.length, severity: "warning", code: "sql-column", table: t.name,
            message: 'The table "' + t.name + '" has no column "' + c.name + '".' + (near ? ' Did you mean "' + near + '"?' : "") });
        });
      }
    });
    var list = Object.keys(tables).sort().map(function (k) { return tables[k]; });
    return {
      tables: list, byName: tables, uses: uses, problems: problems, queries: queries,
      status: { text: "SQL: " + list.length + " tables" + (problems.length ? " · " + problems.length + " ⚠" : ""), tooltip: list.length + " tables in .sql files, " + queries + " queries in Lua. " + (problems.length ? problems.length + " unknown tables or columns (see Problems)." : "No unknown tables or columns."), command: "rescan" },
    };
  }

  async function load(project) { project.sqlFiles = await L.loadFiles(devrelay, ".sql", /\.sql$/i, 300); }
  function onSave(project, e) {
    if (!/\.sql$/i.test(e.rel)) return false;
    if (e.text == null) return "rescan";
    project.sqlFiles = (project.sqlFiles || []).filter(function (f) { return f.rel !== e.rel; }).concat([{ rel: e.rel, text: e.text }]);
    return true;
  }

  function tableDoc(t) {
    return "**" + t.name + "** · " + t.columns.length + " columns\n\n" + t.columns.slice(0, 40).map(function (c) { return "- `" + c.name + "` " + c.type + (c.primary ? " · primary key" : "") + (c.auto ? " · auto" : "") + (c.nullable ? "" : " · not null"); }).join("\n") + (t.columns.length > 40 ? "\n- …" : "") + "\n\n" + t.rel + ":" + t.line;
  }
  function columnDoc(t, c) {
    return "**" + t.name + "." + c.name + "** `" + c.type + "`" + (c.primary ? " · primary key" : "") + (c.auto ? " · auto increment" : "") + (c.nullable ? " · can be NULL" : " · not null") + (c.def ? " · default " + c.def : "") + "\n\n" + c.rel + ":" + c.line;
  }
  /* Is the cursor inside the first string argument of a query call on this line? Returns the query text before the cursor. */
  function queryBefore(lineText, column) {
    var before = lineText.slice(0, column - 1), re = new RegExp(CALL.source, "g"), m, last = null;
    while ((m = re.exec(before))) last = m;
    if (!last) return null;
    var rest = before.slice(last.index + last[0].length), q = /^\s*(['"])((?:\\.|(?!\1)[^\\])*)$/.exec(rest) || /^\s*\[(=*)\[([\s\S]*)$/.exec(rest);
    return q ? q[2] : null;
  }
  function complete(result, ctx) {
    if (!result || !result.tables.length) return [];
    var q = queryBefore(ctx.lineText, ctx.column);
    if (q == null) return [];
    var tableItems = function () { return result.tables.map(function (t) { return { label: t.name, insertText: t.name, detail: t.columns.length + " columns", documentation: tableDoc(t), kind: "struct" }; }); };
    if (/\b(FROM|JOIN|INTO|UPDATE|TABLE)\s+[`"]?\w*$/i.test(q)) return tableItems();
    var whole = q + ctx.lineText.slice(ctx.column - 1), out = [], seen = {};
    tablesIn(whole).forEach(function (x) {
      var t = result.byName[x.name.toLowerCase()];
      if (!t || seen[t.name]) return;
      seen[t.name] = 1;
      t.columns.forEach(function (c) { out.push({ label: c.name, insertText: c.name, detail: t.name + " · " + c.type, documentation: columnDoc(t, c), kind: "field" }); });
    });
    return out.length ? out : tableItems();
  }
  function hover(result, ctx) {
    if (!result || !ctx.word) return null;
    var w = ctx.word.toLowerCase(), t = result.byName[w];
    var inQuery = new RegExp(CALL.source).test(ctx.lineText) || /\b(SELECT|INSERT|UPDATE|DELETE)\b/i.test(ctx.lineText);
    if (!inQuery) return null;
    if (t) return { contents: tableDoc(t) };
    var hits = [];
    tablesIn(ctx.lineText).forEach(function (x) {
      var tt = result.byName[x.name.toLowerCase()];
      var c = tt && tt.columns.find(function (c) { return c.name.toLowerCase() === w; });
      if (c && hits.indexOf(c) < 0) hits.push(columnDoc(tt, c));
    });
    return hits.length ? { contents: hits.join("\n\n---\n\n") } : null;
  }
  root.SqlSchema = { analyze: analyze, load: load, onSave: onSave, complete: complete, hover: hover, parseSql: parseSql, tablesIn: tablesIn, columnsIn: columnsIn };
})(typeof window !== "undefined" ? window : globalThis);
