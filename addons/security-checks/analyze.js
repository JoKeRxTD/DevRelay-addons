/* Security checks for FiveM Lua: server events that trust the client, SQL built from strings,
   ExecuteCommand and load() with outside input, Discord webhooks in client files, and data sent
   to every player. Needs DRLua and DRScan. */
(function (root) {
  "use strict";
  var L = root.DRLua, S = root.DRScan;
  var REWARD = /\b(AddMoney|addMoney|addAccountMoney|AddAccountMoney|setAccountMoney|SetMoney|AddItem|addInventoryItem|SetJob|setJob|setGroup|SetPlayerGroup|SetMetaData|SetMetadata|GiveWeaponToPed|addWeapon|AddWeapon|AddVehicle|SetPlayerRoutingBucket)\s*\(/g;
  var PLAYER_ID = /^(target|targetid|targetsrc|targetsource|playerid|player|pid|id|src|serverid|tgt|victim|other)$/i;
  var USE_ID = /\b(GetPlayer|GetPlayerFromId|GetPlayerPed|DropPlayer|GetPlayerName|GetPlayerIdentifiers|GetPlayerIdentifierByType|TriggerClientEvent|SetEntityCoords|kickPlayer|Kick)\s*\(/g;
  var SQL = /\b(?:MySQL\.(?:Async\.|Sync\.)?\w+(?:\.await)?|exports\s*(?:\.|\[\s*['"])(?:oxmysql|ghmattimysql|mysql-async)(?:['"]\s*\])?\s*:\s*\w+)\s*\(/g;
  var SECRET = /\b(identifier|license|steam|discord|citizenid|charid|ip|endpoint|token|password|phone|iban|bank)\b/i;

  /* Removes string literals so ".." inside a string is not taken for concatenation. */
  var noStrings = function (s) { return s.replace(/(['"])(?:\\.|(?!\1)[^\\\n])*\1/g, '""').replace(/\[(=*)\[[\s\S]*?\]\1\]/g, '""'); };
  var hasWord = function (text, word) { return new RegExp("(^|[^\\w.:])" + word.replace(/\W/g, "") + "(?![\\w])").test(noStrings(text)); };

  function at(file, index, length, severity, code, message) {
    var pos = L.position(file.text, index);
    return { rel: file.rel, line: pos.line, column: pos.column, endColumn: pos.column + Math.max(1, length), severity: severity, code: code, message: message };
  }
  var serverish = function (f) { return f.side === "server"; };

  function analyze(project, settings) {
    settings = settings || {};
    var problems = [];
    project.files.forEach(function (f) {
      var m, re;
      /* 1. Server net events that give money, items or jobs. */
      if (serverish(f)) S.handlers(f).forEach(function (h) {
        if (!h.net) return;
        var body = f.code.slice(h.start, h.end), firstIf = body.search(/\bif\b/);
        var rr = new RegExp(REWARD.source, "g"), x;
        while ((x = rr.exec(body))) {
          var abs = h.start + x.index;
          if (!L.inCode(f, abs)) continue;
          var args = S.callArgs(f.code, abs + x[0].length - 1).join(","), from = h.params.filter(function (p) { return hasWord(args, p); });
          if (from.length) problems.push(at(f, abs, x[1].length, "warning", "sec-client-value",
            x[1] + " uses " + from.map(function (p) { return '"' + p + '"'; }).join(", ") + ' sent by the client in "' + h.name + '". A cheater can send any value: check it on the server (allowed items, amount limits, distance, job, cooldown).'));
          else if (firstIf < 0 || firstIf > x.index) problems.push(at(f, abs, x[1].length, settings.strict ? "warning" : "info", "sec-no-check",
            'Anyone can trigger "' + h.name + '" as often as they like, and it runs ' + x[1] + " without any check first. Check the player's job, distance or a cooldown."));
        }
        /* 2. A player id from the client used to act on another player. */
        h.params.filter(function (p) { return PLAYER_ID.test(p); }).forEach(function (p) {
          var ru = new RegExp(USE_ID.source, "g"), y;
          while ((y = ru.exec(body))) {
            var abs = h.start + y.index, a = S.callArgs(f.code, abs + y[0].length - 1), arg = y[1] === "TriggerClientEvent" ? a[1] : a[0];
            if (!arg || !new RegExp("^(tonumber\\s*\\(\\s*)?" + p + "\\b").test(arg.trim())) continue;
            problems.push(at(f, abs, y[1].length, "warning", "sec-client-player",
              y[1] + ' uses the player id "' + p + '" sent by the client in "' + h.name + '". Use source for the sender, and check that a target player is allowed (nearby, right job).'));
            break;
          }
        });
      });
      /* 3. SQL queries built with .. or string.format. */
      re = new RegExp(SQL.source, "g");
      while ((m = re.exec(f.code))) {
        if (!L.inCode(f, m.index)) continue;
        var q = S.callArgs(f.code, m.index + m[0].length - 1)[0] || "";
        if (/\.\./.test(noStrings(q)) || /\bstring\.format\b|\(\s*['"][^'"]*%s/.test(q)) problems.push(at(f, m.index, m[0].length - 1, "warning", "sec-sql",
          "This query is built from strings. Use ? placeholders and pass the values in the parameter table, so player input can't change the query (SQL injection)."));
      }
      /* 4. ExecuteCommand and load() with values built at runtime. */
      re = /\b(ExecuteCommand|load|loadstring)\s*\(/g;
      while ((m = re.exec(f.code))) {
        if (!L.inCode(f, m.index) || /[.:]$/.test(f.code.slice(Math.max(0, m.index - 1), m.index))) continue;
        var arg = (S.callArgs(f.code, m.index + m[0].length - 1)[0] || "").trim();
        if (!arg || /^(['"])[^'"]*\1$/.test(arg) || /^LoadResourceFile\s*\(/.test(arg)) continue;
        if (m[1] === "ExecuteCommand" && f.side !== "server") continue;
        problems.push(at(f, m.index, m[1].length, "warning", "sec-exec",
          m[1] === "ExecuteCommand" ? "ExecuteCommand with a value built at runtime. If any part comes from a player, they can run other console commands. Only allow known values." : m[1] + "() runs code built at runtime. If any part comes from a player or the network, they can run any code."));
      }
      /* 5. Discord webhooks in the code. */
      re = /https?:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/g;
      while ((m = re.exec(f.code))) {
        var client = f.side === "client" || f.side === "shared";
        problems.push(at(f, m.index, m[0].length, client ? "error" : "info", "sec-webhook", client
          ? "A Discord webhook in a " + f.side + " file. Players can read client and shared files and use it to spam or delete your channel. Move it to a server file or a convar."
          : "A Discord webhook in the code. Consider a convar (GetConvar) so it isn't shared with the resource."));
      }
      /* 6. Data sent to every player. */
      if (f.side === "server") {
        re = /\bTrigger(?:Latent)?ClientEvent\s*\(/g;
        while ((m = re.exec(f.code))) {
          if (!L.inCode(f, m.index)) continue;
          var a = S.callArgs(f.code, m.index + m[0].length - 1, 12);
          if ((a[1] || "").trim() !== "-1") continue;
          var sent = a.slice(2).join(","), w = SECRET.exec(noStrings(sent));
          if (w) problems.push(at(f, m.index, 18, "info", "sec-broadcast", 'This sends "' + w[1] + '" data to every player (-1). Send it only to the players who need it.'));
        }
      }
    });
    var c = { error: 0, warning: 0, info: 0 };
    problems.forEach(function (p) { c[p.severity]++; });
    var n = c.error + c.warning;
    return {
      problems: problems,
      status: { text: n ? "Security: " + n + " ⚠" : "Security: OK", tooltip: (n ? n + " security problem" + (n === 1 ? "" : "s") : "No security problems found") + (c.info ? " and " + c.info + " note" + (c.info === 1 ? "" : "s") : "") + ". See Problems or the Security tab.", command: "rescan" },
    };
  }
  root.SecurityChecks = { analyze: analyze };
})(typeof window !== "undefined" ? window : globalThis);
