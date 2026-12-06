/* @include writer.js */
/* @templates */
async function addBridge(context) {
  try {
    var res = await DRWriter.pickResource(context);
    var rel = function (f) { return DRWriter.join(res.dir, "bridge/" + f); };
    var targets = ["init.lua", "server.lua", "client.lua"].map(rel);
    var found = await DRWriter.anyExist(targets);
    if (found.length) return devrelay.notify(res.name + " already has " + found.join(", ") + ". Nothing was changed.");
    var files = [];
    for (var name of ["init.lua", "server.lua", "client.lua"]) {
      files.push({ rel: rel(name), text: TEMPLATES[name] });
    }
    await DRWriter.writeFiles(files);
    var manifest = await devrelay.files.read(res.manifest), lines = [];
    if (!DRWriter.hasEntry(manifest, "bridge/init.lua")) lines.push("shared_script 'bridge/init.lua'");
    if (!DRWriter.hasEntry(manifest, "bridge/client.lua")) lines.push("client_script 'bridge/client.lua'");
    if (!DRWriter.hasEntry(manifest, "bridge/server.lua")) lines.push("server_script 'bridge/server.lua'");
    if (lines.length) await devrelay.files.write(res.manifest, DRWriter.insertBeforeScripts(manifest, ["-- Framework bridge (Qbox, ESX, QBCore, ox_inventory)"].concat(lines)));
    await devrelay.openFile(rel("server.lua"), 1);
    devrelay.notify("Added a framework bridge to " + res.name + ". Use Bridge.GetPlayer, Bridge.AddMoney, Bridge.AddItem, Bridge.Notify and the rest instead of framework calls.");
  } catch (e) {
    devrelay.notify("Framework bridge: " + (e && e.message || e));
  }
}
devrelay.registerCommand("add", "Framework bridge: Add to resource", addBridge);
devrelay.addMenuItem({ where: "explorer", label: "Add framework bridge", command: "add" });
