/* Shared FiveM scanners: commands, key mappings, events, exports and callbacks in a Lua file.
   Needs DRLua (lua.js). Each result has rel, line, column and the file's side and resource. */
(function (root) {
  "use strict";
  var L = root.DRLua;

  /* Raw text of the arguments of the call whose "(" is at open, split at top-level commas. */
  function callArgs(code, open, max) {
    var args = [], depth = 0, start = open + 1, i = open + 1, n = Math.min(code.length, open + 20000);
    max = max || 8;
    for (; i < n; i++) {
      var c = code[i];
      if (c === '"' || c === "'") { i++; while (i < n && code[i] !== c && code[i] !== "\n") i += code[i] === "\\" ? 2 : 1; continue; }
      if (c === "[" && /^\[=*\[/.test(code.slice(i, i + 12))) { var lv = /^\[(=*)\[/.exec(code.slice(i, i + 12))[1], e = code.indexOf("]" + lv + "]", i); if (e < 0) break; i = e + lv.length + 1; continue; }
      if (c === "(" || c === "{" || c === "[") depth++;
      else if (c === ")" || c === "}" || c === "]") {
        if (depth === 0) { args.push(code.slice(start, i).trim()); break; }
        depth--;
      } else if (c === "," && depth === 0) { args.push(code.slice(start, i).trim()); start = i + 1; if (args.length >= max) break; }
    }
    return args;
  }
  /* "text" or 'text' → text; anything else → null. */
  function str(raw) {
    var m = /^(['"])((?:\\.|(?!\1)[^\\])*)\1$/.exec((raw || "").trim());
    return m ? m[2].replace(/\\(['"\\])/g, "$1") : null;
  }
  /* "a" or { "a", "b" } → ["a"] / ["a", "b"]. */
  function strList(raw) {
    raw = (raw || "").trim();
    var one = str(raw);
    if (one != null) return [one];
    if (raw[0] !== "{") return [];
    var out = [], re = /(['"])((?:\\.|(?!\1)[^\\\n])*)\1/g, m;
    while ((m = re.exec(raw))) out.push(m[2]);
    return out;
  }
  /* key = value from a Lua table literal. */
  function field(raw, key) {
    var m = new RegExp("\\b" + key + "\\s*=\\s*((['\"])(?:\\\\.|(?!\\2)[^\\\\\\n])*\\2|true|false|[\\w.]+)").exec(raw || "");
    if (!m) return null;
    var s = str(m[1]);
    return s != null ? s : m[1];
  }

  /* Calls matching re (which must end just before the "("), with their parsed arguments. */
  function calls(file, re, fn) {
    var out = [], m, g = new RegExp(re.source + "\\s*\\(", "g");
    while ((m = g.exec(file.code))) {
      if (!L.inCode(file, m.index)) continue;
      var open = m.index + m[0].length - 1, args = callArgs(file.code, open);
      var pos = L.position(file.text, m.index);
      var made = fn(args, m);
      [].concat(made || []).forEach(function (x) {
        if (x) out.push(Object.assign({ rel: file.rel, line: pos.line, column: pos.column, endColumn: pos.column + m[0].length - 1, side: file.side, resource: file.resource }, x));
      });
    }
    return out;
  }

  function commands(file) {
    var list = [];
    list = list.concat(calls(file, /\bRegisterCommand/, function (a) {
      var name = str(a[0]);
      return name && { name: name, via: "RegisterCommand", restricted: (a[2] || "").trim() === "true", help: "" };
    }));
    list = list.concat(calls(file, /\blib\.addCommand/, function (a) {
      var props = a[1] || "", r = field(props, "restricted");
      return strList(a[0]).map(function (name) { return { name: name, via: "lib.addCommand", restricted: !!r && r !== "false", help: field(props, "help") || "" }; });
    }));
    list = list.concat(calls(file, /\b[\w.]*Commands\.Add/, function (a) {
      var name = str(a[0]);
      return name && { name: name, via: "QBCore.Commands.Add", restricted: !!str(a[5]) && str(a[5]) !== "user", help: str(a[1]) || "" };
    }));
    list = list.concat(calls(file, /\bESX\.RegisterCommand/, function (a) {
      var group = str(a[1]) || "";
      return strList(a[0]).map(function (name) { return { name: name, via: "ESX.RegisterCommand", restricted: !!group && group !== "user", help: field(a[4], "help") || "" }; });
    }));
    return list;
  }

  /* RegisterKeyMapping('command', 'description', 'keyboard', 'F5') and lib.addKeybind({ ... }). */
  function keymaps(file) {
    return calls(file, /\bRegisterKeyMapping/, function (a) {
      var name = str(a[0]);
      return name && { command: name, description: str(a[1]) || "", mapper: (str(a[2]) || "keyboard").toLowerCase(), key: (str(a[3]) || "").toUpperCase(), via: "RegisterKeyMapping" };
    }).concat(calls(file, /\blib\.addKeybind/, function (a) {
      var name = field(a[0], "name");
      return name && { command: name, description: field(a[0], "description") || "", mapper: (field(a[0], "defaultMapper") || "keyboard").toLowerCase(), key: (field(a[0], "defaultKey") || "").toUpperCase(), via: "lib.addKeybind" };
    }));
  }

  function events(file) {
    var on = calls(file, /\bRegisterNetEvent/, function (a) { var n = str(a[0]); return n && { name: n, kind: "net" }; })
      .concat(calls(file, /\bRegisterServerEvent/, function (a) { var n = str(a[0]); return n && { name: n, kind: "net" }; }))
      .concat(calls(file, /\bAddEventHandler/, function (a) { var n = str(a[0]); return n && { name: n, kind: "handler" }; }));
    var sends = calls(file, /\bTrigger(?:Latent)?ServerEvent/, function (a) { var n = str(a[0]); return n && { name: n, to: "server" }; })
      .concat(calls(file, /\bTrigger(?:Latent)?ClientEvent/, function (a) { var n = str(a[0]); return n && { name: n, to: "client", target: (a[1] || "").trim() }; }))
      .concat(calls(file, /\bTriggerEvent/, function (a) { var n = str(a[0]); return n && { name: n, to: "local" }; }));
    return { on: on, sends: sends };
  }

  /* exports('name', fn) defined here, and exports['res'] / exports.res used from other resources. */
  function exportsOf(file) {
    var defined = calls(file, /(?:^|[^.\w])exports/, function (a) { var n = str(a[0]); return n && { name: n }; });
    var used = [], re = /\bexports\s*(?:\[\s*(['"])([\w-]+)\1\s*\]|\.([\w]+))\s*[:.]\s*([\w]+)/g, m;
    while ((m = re.exec(file.code))) {
      if (!L.inCode(file, m.index)) continue;
      var pos = L.position(file.text, m.index);
      used.push({ resource: m[2] || m[3], name: m[4], rel: file.rel, line: pos.line, side: file.side });
    }
    return { defined: defined, used: used };
  }

  /* Event handlers with an inline function: RegisterNetEvent / AddEventHandler('name', function(a, b) … end).
     Returns { name, net, params, start (of "function"), end, line, column, endColumn, side, rel }. */
  function handlers(file) {
    var out = [], re = /\b(RegisterNetEvent|RegisterServerEvent|AddEventHandler)\s*\(\s*(['"])((?:\\.|(?!\2)[^\\\n])*)\2\s*,\s*function\s*\(([^)]*)\)/g, m;
    while ((m = re.exec(file.code))) {
      if (!L.inCode(file, m.index)) continue;
      var fn = m.index + m[0].lastIndexOf("function"), end = L.blockEnd(file.masked, fn), pos = L.position(file.text, m.index);
      out.push({ name: m[3], net: m[1] !== "AddEventHandler", params: m[4].split(",").map(function (x) { return x.trim(); }).filter(function (x) { return /^[A-Za-z_]\w*$/.test(x); }),
        start: fn, end: end, line: pos.line, column: pos.column, endColumn: pos.column + m[1].length, side: file.side, rel: file.rel, resource: file.resource });
    }
    return out;
  }

  /* Game and framework events that come from outside the project. */
  var BUILTIN_EVENTS = /^(onResourceStart|onResourceStop|onResourceStarting|onClientResourceStart|onClientResourceStop|onServerResourceStart|onServerResourceStop|playerDropped|playerConnecting|playerJoining|playerEnteredScope|playerLeftScope|gameEventTriggered|populationPedCreating|entityCreated|entityCreating|entityRemoved|weaponDamageEvent|explosionEvent|chatMessage|baseevents:.*|txAdmin:.*|txsv:.*)$/;
  var FRAMEWORK_PREFIX = /^(esx|esx_\w+|QBCore|qb-\w+|qbx_\w+|qbx|ox|ox_\w+|chat|txAdmin|hud|pma-voice|cfx|__cfx_\w+|ps-\w+|okokNotify|mythic_notify)[:.]/i;

  root.DRScan = { callArgs: callArgs, str: str, strList: strList, field: field, calls: calls, commands: commands, keymaps: keymaps, events: events, exports: exportsOf,
    handlers: handlers, BUILTIN_EVENTS: BUILTIN_EVENTS, FRAMEWORK_PREFIX: FRAMEWORK_PREFIX };
})(typeof window !== "undefined" ? window : globalThis);
