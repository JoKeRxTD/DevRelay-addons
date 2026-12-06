/* @include store.js */
(function () {
  "use strict";

  /* The position under the cursor: the selection, else the current line. */
  async function cursorPosition() {
    var f = await devrelay.getActiveFile();
    if (!f) return null;
    return Locations.parse(f.selection) || Locations.parse(f.lineText);
  }

  devrelay.registerCommand("add-cursor", "Saved locations: Save the position under the cursor", async function () {
    var pos = await cursorPosition();
    if (!pos) return devrelay.notify("Put the cursor on a vector3(…), vector4(…) or { x =, y =, z = } first.");
    var loc = await Locations.add(devrelay, pos);
    devrelay.notify("Saved " + Locations.format(loc, "vector4") + " as \"" + loc.name + "\". Rename it in the Locations tab.");
  });

  devrelay.registerCommand("teleport-cursor", "Saved locations: Teleport to the position under the cursor", async function () {
    var pos = await cursorPosition();
    if (!pos) return devrelay.notify("Put the cursor on a vector3(…) or vector4(…) first.");
    var r = await devrelay.fivem.teleport(pos);
    devrelay.notify("Teleported player " + r.player + " to " + Locations.format(pos, "vector3") + ".");
  });

  devrelay.addMenuItem({ where: "editor", label: "Save position to Locations", command: "add-cursor" });
  devrelay.addMenuItem({ where: "editor", label: "Teleport to this position", command: "teleport-cursor" });

  /* F9 captures from the game. Saved straight away when the setting is on. */
  devrelay.on("fivemCoords", async function (c) {
    var s = await devrelay.getSettings();
    if (!s.autoAddCaptures) return;
    try {
      var loc = await Locations.add(devrelay, { x: c.x, y: c.y, z: c.z, h: c.h }, c.name ? "Capture by " + c.name : "Capture", "Captures");
      devrelay.notify("Saved F9 capture as \"" + loc.name + "\".");
    } catch (e) { devrelay.notify(String(e && e.message || e)); }
  });

  /* Autocomplete: type "loc:" in Lua to insert a saved location. */
  devrelay.registerCompletionProvider("lua", async function (ctx) {
    var typed = /loc:[\w -]*$/i.exec((ctx.lineText || "").slice(0, ctx.column - 1));
    if (!typed) return [];
    var s = await devrelay.getSettings(), data = await Locations.load(devrelay);
    return data.locations.map(function (l) {
      return { label: "loc:" + l.name, kind: "value", insertText: Locations.format(l, s.format), detail: Locations.format(l, "vector4"),
        documentation: (l.group ? l.group + " · " : "") + (l.notes || "Saved location"), replaceBefore: typed[0].length };
    });
  }, [":"]);
})();
