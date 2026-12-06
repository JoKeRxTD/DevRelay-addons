/* Performance hints for FiveM Lua: work done every frame, slow distance checks, network events
   and exports every frame, and database queries inside loops. Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;

  function at(file, index, length, severity, code, message) {
    var pos = L.position(file.text, index);
    return { rel: file.rel, line: pos.line, column: pos.column, endColumn: pos.column + Math.max(1, length), severity: severity, code: code, message: message };
  }
  /* The Wait calls directly in a loop body (not inside a nested function). */
  function waits(f, start, end) {
    var out = [], re = /\b(?:Citizen\.)?Wait\s*\(\s*([^)]*)\)/g, m, body = f.code.slice(start, end);
    while ((m = re.exec(body))) if (L.inCode(f, start + m.index)) out.push({ index: start + m.index, arg: m[1].trim() });
    return out;
  }

  function analyze(project) {
    var problems = [], loops = 0;
    project.files.forEach(function (f) {
      var m, re;
      /* Loops that run every frame. */
      re = /\bwhile\b[^\n]*?\bdo\b/g;
      while ((m = re.exec(f.masked))) {
        if (!L.inCode(f, m.index)) continue;
        var end = L.blockEnd(f.masked, m.index), w = waits(f, m.index, end);
        var frame = w.length && w.every(function (x) { return x.arg === "0" || x.arg === "" || x.arg === "1"; });
        if (!frame) continue;
        loops++;
        var nested = L.blocks(f.masked, m.index + m[0].length, end), body = f.code.slice(m.index, end);
        var guarded = function (abs) { return nested.some(function (b) { return b.kw !== "do" && b.start < abs && abs < b.end; }); };
        var found = function (regex, fn) {
          var rx = new RegExp(regex.source, "g"), x;
          while ((x = rx.exec(body))) { var abs = m.index + x.index; if (L.inCode(f, abs)) fn(abs, x); }
        };
        var once = {};
        found(/\b(GetGamePool|GetActivePlayers|GetClosestObjectOfType|GetClosestVehicle|GetClosestPed)\s*\(/, function (abs, x) {
          if (once[x[1]]) return; once[x[1]] = 1;
          problems.push(at(f, abs, x[1].length, "warning", "perf-heavy", x[1] + " runs every frame here and is slow. Run it every few hundred ms in a separate loop and keep the result."));
        });
        found(/\b(PlayerPedId|GetPlayerPed\s*\(\s*-1\s*\))\s*\(?/, function (abs, x) {
          if (once.ped) return; once.ped = 1;
          problems.push(at(f, abs, x[1].length, "info", "perf-ped", "PlayerPedId() is called every frame. Read it once before the loop, or use cache.ped from ox_lib."));
        });
        found(/\bTrigger(?:Latent)?ServerEvent\s*\(/, function (abs) {
          if (guarded(abs) || once.net) return; once.net = 1;
          problems.push(at(f, abs, 18, "warning", "perf-net", "This sends a network event every frame. Send it only when something changes."));
        });
        found(/\bexports\s*(?:\.|\[)[^(]*\(/, function (abs) {
          if (guarded(abs) || once.exp) return; once.exp = 1;
          problems.push(at(f, abs, 7, "info", "perf-export", "An export is called every frame. Calls into another resource are slow; keep the result and refresh it less often."));
        });
        found(/\bGetHashKey\s*\(\s*['"]/, function (abs) {
          if (once.hash) return; once.hash = 1;
          problems.push(at(f, abs, 10, "info", "perf-hash", "GetHashKey with a fixed name every frame. Use a backtick hash (`prop_name`), which is worked out once when the script loads."));
        });
        found(/\bprint\s*\(/, function (abs) {
          if (guarded(abs) || once.print) return; once.print = 1;
          problems.push(at(f, abs, 5, "info", "perf-print", "print() runs every frame and fills the console."));
        });
        found(/\bjson\.decode\s*\(\s*LoadResourceFile|\bLoadResourceFile\s*\(/, function (abs) {
          if (once.file) return; once.file = 1;
          problems.push(at(f, abs, 16, "warning", "perf-file", "A file is read every frame. Read it once when the script starts."));
        });
        if (/#\s*\(|GetDistanceBetweenCoords|\bVdist2?\s*\(/.test(body) && !guarded(w[0].index)) {
          problems.push(at(f, w[0].index, 4, "info", "perf-sleep", "This loop checks a distance every frame. Sleep longer when the player is far away (for example Wait(sleep) with sleep = 1000, and 0 only when close)."));
        }
      }
      /* Slow distance natives anywhere. */
      re = /\b(GetDistanceBetweenCoords|Vdist2?)\s*\(/g;
      while ((m = re.exec(f.code))) {
        if (!L.inCode(f, m.index)) continue;
        problems.push(at(f, m.index, m[1].length, "info", "perf-distance", m[1] + " is slower than vector maths. Use #(coordsA - coordsB) with vector3 values."));
      }
      /* Database queries inside loops. */
      if (f.side !== "client") {
        re = /\b(?:for|while)\b[^\n]*?\bdo\b/g;
        while ((m = re.exec(f.masked))) {
          if (!L.inCode(f, m.index)) continue;
          var e2 = L.blockEnd(f.masked, m.index), part = f.code.slice(m.index, e2);
          var q = /\b(?:MySQL\.\w+(?:\.\w+)?|exports\s*(?:\.|\[\s*['"])oxmysql(?:['"]\s*\])?\s*:\s*\w+)\s*\(/.exec(part);
          if (q && L.inCode(f, m.index + q.index) && !/\bwhile\s+true\b/.test(f.code.slice(m.index, m.index + 12))) {
            problems.push(at(f, m.index + q.index, q[0].length - 1, "warning", "perf-sql-loop", "A database query inside a loop runs once per step. Use one query for all rows (WHERE id IN (?)) or MySQL.transaction."));
            re.lastIndex = e2;
          }
        }
      }
    });
    var c = DRRunner.counts(problems);
    return {
      problems: problems, loops: loops,
      status: { text: "Perf: " + (c.warning ? c.warning + " ⚠ · " : "") + c.info + " hints", tooltip: loops + " loops run every frame. " + c.warning + " warnings and " + c.info + " hints (see Problems or the Performance tab).", command: "rescan" },
    };
  }
  root.PerformanceHints = { analyze: analyze };
})(typeof window !== "undefined" ? window : globalThis);
