/* @include lua.js */
/* @include fivem-scan.js */
/* @include generate.js */
(function () {
  "use strict";

  /* The resource (folder with fxmanifest.lua) that contains rel, or rel itself when it is one. */
  async function resourceFor(rel) {
    var manifests = (await devrelay.files.list("fxmanifest.lua")).concat(await devrelay.files.list("__resource.lua"))
      .filter(function (f) { return /(^|\/)(fxmanifest|__resource)\.lua$/i.test(f); });
    var best = null;
    manifests.forEach(function (m) {
      var dir = DRLua.dirOf(m);
      if ((dir === "" || rel === dir || rel.indexOf(dir + "/") === 0) && (!best || dir.length > best.dir.length || dir === best.dir && /fxmanifest/i.test(m))) best = { dir: dir, rel: m };
    });
    return best;
  }

  async function generate(context) {
    var rel = context && context.rel;
    if (!rel) { var f = await devrelay.getActiveFile(); rel = f && f.rel; }
    if (!rel) return devrelay.notify("Open a file in a resource, or right-click a resource folder in the Explorer.");
    var found = await resourceFor(rel);
    if (!found) return devrelay.notify("No fxmanifest.lua found for " + rel + ".");
    var manifest = DRLua.parseManifest(await devrelay.files.read(found.rel));
    var resource = { name: DRLua.baseName(found.dir) || "resource", dir: found.dir, rel: found.rel, manifest: manifest };
    var resources = {}; resources[found.dir] = resource;
    var prefix = found.dir ? found.dir + "/" : "";
    var rels = (await devrelay.files.list(prefix)).filter(function (x) {
      return x.indexOf(prefix) === 0 && /\.lua$/i.test(x) && !/(^|\/)(fxmanifest|__resource)\.lua$/i.test(x);
    }).slice(0, 400);
    var project = { files: [], resources: resources };
    for (var i = 0; i < rels.length; i++) {
      try { DRLua.update(project, rels[i], await devrelay.files.read(rels[i])); } catch (e) {}
    }
    var block = ResourceDocs.generate(resource, project.files, new Date().toISOString().slice(0, 10));
    var target = prefix + "README.md", existing = null;
    try { existing = await devrelay.files.read(target); } catch (e) {}
    await devrelay.files.write(target, ResourceDocs.merge(existing, block, resource));
    await devrelay.openFile(target, 1);
    devrelay.notify((existing == null ? "Created " : "Updated ") + target + " from " + project.files.length + " Lua files.");
  }

  devrelay.registerCommand("generate", "Resource docs: Generate README for this resource", generate);
  devrelay.addMenuItem({ where: "explorer", label: "Generate resource README", command: "generate" });
  devrelay.addMenuItem({ where: "tab", label: "Generate resource README", command: "generate" });
})();
