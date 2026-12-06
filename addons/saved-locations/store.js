/* Saved locations: shared by plugin.js and the sidebar. The list lives in the project, in
   .devrelay/locations.json, so it can be committed and shared with the team. */
(function (root) {
  "use strict";
  var FILE = ".devrelay/locations.json";
  var num = "(-?\\d+(?:\\.\\d+)?)", sep = "\\s*,\\s*";

  function round(n) { return Math.round(n * 100) / 100; }
  function fixed(n) { return round(n).toFixed(2); }

  /* Reads a position from code: vector3/vector4/vec3/vec4(...), { x = 1, y = 2, z = 3, w = 4 },
     or plain "x, y, z[, h]". Returns { x, y, z, h } or null. */
  function parse(text) {
    if (!text) return null;
    var m = new RegExp("\\b(?:vector|vec)([34])\\s*\\(\\s*" + num + sep + num + sep + num + "(?:" + sep + num + ")?\\s*\\)").exec(text);
    if (m) return { x: +m[2], y: +m[3], z: +m[4], h: m[5] != null ? +m[5] : null };
    var t = {}, re = /\b([xyzwh]|heading)\s*[=:]\s*(-?\d+(?:\.\d+)?)/gi, k;
    while ((k = re.exec(text))) t[k[1].toLowerCase()] = +k[2];
    if (t.x != null && t.y != null && t.z != null) return { x: t.x, y: t.y, z: t.z, h: t.w != null ? t.w : t.h != null ? t.h : t.heading != null ? t.heading : null };
    m = new RegExp("^\\s*" + num + sep + num + sep + num + "(?:" + sep + num + ")?\\s*$").exec(text);
    if (m) return { x: +m[1], y: +m[2], z: +m[3], h: m[4] != null ? +m[4] : null };
    return null;
  }

  function format(loc, kind) {
    var h = loc.h != null ? loc.h : 0;
    if (kind === "vector3") return "vector3(" + fixed(loc.x) + ", " + fixed(loc.y) + ", " + fixed(loc.z) + ")";
    if (kind === "table") return "{ x = " + fixed(loc.x) + ", y = " + fixed(loc.y) + ", z = " + fixed(loc.z) + ", w = " + fixed(h) + " }";
    return "vector4(" + fixed(loc.x) + ", " + fixed(loc.y) + ", " + fixed(loc.z) + ", " + fixed(h) + ")";
  }

  async function load(devrelay) {
    var text;
    try { text = await devrelay.files.read(FILE); } catch (e) { return { version: 1, locations: [] }; }
    try {
      var data = JSON.parse(text);
      var list = Array.isArray(data && data.locations) ? data.locations : [];
      return { version: 1, locations: list.filter(function (l) { return l && isFinite(l.x) && isFinite(l.y) && isFinite(l.z); }).map(function (l) {
        return { id: String(l.id || id()), name: String(l.name || "Location"), group: String(l.group || ""), x: +l.x, y: +l.y, z: +l.z, h: l.h != null && isFinite(l.h) ? +l.h : null, notes: String(l.notes || ""), added: l.added || "" };
      }) };
    } catch (e) { throw new Error(FILE + " is not valid JSON. Fix or delete it first."); }
  }

  async function save(devrelay, data) {
    var clean = { version: 1, locations: data.locations.map(function (l) {
      var o = { id: l.id, name: l.name, x: round(l.x), y: round(l.y), z: round(l.z) };
      if (l.h != null) o.h = round(l.h);
      if (l.group) o.group = l.group;
      if (l.notes) o.notes = l.notes;
      if (l.added) o.added = l.added;
      return o;
    }) };
    await devrelay.files.write(FILE, JSON.stringify(clean, null, 2) + "\n");
  }

  function id() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* Adds a location and saves. Returns it. */
  async function add(devrelay, pos, name, group) {
    var data = await load(devrelay);
    var loc = { id: id(), name: name || "Location " + (data.locations.length + 1), group: group || "", x: pos.x, y: pos.y, z: pos.z, h: pos.h, notes: "", added: new Date().toISOString().slice(0, 10) };
    data.locations.push(loc);
    await save(devrelay, data);
    return loc;
  }

  root.Locations = { FILE: FILE, parse: parse, format: format, load: load, save: save, add: add };
})(typeof window !== "undefined" ? window : globalThis);
