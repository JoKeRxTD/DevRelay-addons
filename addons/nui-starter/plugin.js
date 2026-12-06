/* @include writer.js */
/* @templates */
var REACT = ["package.json", "vite.config.ts", "tsconfig.json", "tsconfig.node.json", "index.html", "gitignore", "src/main.tsx", "src/theme.ts", "src/index.css", "src/vite-env.d.ts",
  "src/components/App.tsx", "src/hooks/useNuiEvent.ts", "src/utils/fetchNui.ts", "src/utils/debugData.ts", "src/utils/misc.ts"];
var HTML = ["index.html", "style.css", "script.js"];

function template(path, name) {
  if (TEMPLATES[path] == null) throw Error("Missing template " + path);
  return TEMPLATES[path].split("__RESOURCE__").join(name);
}
function installCommand(dir) {
  var web = DRWriter.join(dir, "web");
  if (/['"`$]/.test(web)) throw Error("The resource path has quotes or $ in it. Run npm install and npm run build in " + web + " yourself.");
  return "npm --prefix '" + web + "' install; npm --prefix '" + web + "' run build";
}
async function install(res) {
  try { await devrelay.runInTerminal(installCommand(res.dir)); }
  catch (e) { devrelay.notify("NUI starter: " + (e && e.message || e) + " Run \"NUI starter: Install and build\" when you are ready."); }
}

async function create(kind, context) {
  try {
    var res = await DRWriter.pickResource(context);
    var manifest = await devrelay.files.read(res.manifest);
    if (/^[ \t]*ui_page\b/m.test(manifest)) return devrelay.notify(res.name + " already has a ui_page in fxmanifest.lua. Nothing was changed.");
    var folder = kind === "react" ? "web" : "html", list = kind === "react" ? REACT : HTML;
    var out = list.map(function (f) { return { src: kind + "/" + f, rel: DRWriter.join(res.dir, folder + "/" + (f === "gitignore" ? ".gitignore" : f)) }; });
    out.push({ src: "lua/nui.lua", rel: DRWriter.join(res.dir, "client/nui.lua") });
    var found = await DRWriter.anyExist(out.map(function (f) { return f.rel; }));
    if (found.length) return devrelay.notify(res.name + " already has " + found.slice(0, 4).join(", ") + (found.length > 4 ? "…" : "") + ". Nothing was changed.");
    var files = [];
    for (var i = 0; i < out.length; i++) files.push({ rel: out[i].rel, text: template(out[i].src, res.name) });
    await DRWriter.writeFiles(files);

    var page = kind === "react" ? "web/build/index.html" : "html/index.html";
    manifest = manifest.replace(/\s*$/, "\n\n") + "ui_page '" + page + "'\n";
    manifest = DRWriter.addFiles(manifest, kind === "react" ? ["web/build/index.html", "web/build/**/*"] : ["html/index.html", "html/style.css", "html/script.js"]);
    if (!DRWriter.hasEntry(manifest, "client/nui.lua")) manifest = DRWriter.addScript(manifest, "client_script", "client/nui.lua");
    await devrelay.files.write(res.manifest, manifest);

    if (kind === "react") {
      await devrelay.openFile(DRWriter.join(res.dir, "web/src/components/App.tsx"), 1);
      devrelay.notify("Added a React + Mantine page to " + res.name + " in web/. Next: npm install and npm run build (DevRelay asks before running them). In game: /" + res.name + ":ui");
      await install(res);
    } else {
      await devrelay.openFile(DRWriter.join(res.dir, "html/index.html"), 1);
      devrelay.notify("Added an HTML page to " + res.name + " in html/. Restart the resource and use /" + res.name + ":ui in game.");
    }
  } catch (e) {
    devrelay.notify("NUI starter: " + (e && e.message || e));
  }
}

devrelay.registerCommand("react", "NUI starter: React + TypeScript + Mantine", function (c) { return create("react", c); });
devrelay.registerCommand("html", "NUI starter: HTML, CSS and JS", function (c) { return create("html", c); });
devrelay.registerCommand("install", "NUI starter: Install and build", async function (c) {
  try {
    var res = await DRWriter.pickResource(c);
    if (!(await DRWriter.exists(DRWriter.join(res.dir, "web/package.json")))) return devrelay.notify(res.name + " has no web/package.json. Run \"NUI starter: React + TypeScript + Mantine\" first.");
    await install(res);
  } catch (e) { devrelay.notify("NUI starter: " + (e && e.message || e)); }
});
devrelay.addMenuItem({ where: "explorer", label: "Add NUI page (React + Mantine)", command: "react" });
devrelay.addMenuItem({ where: "explorer", label: "Add NUI page (HTML, CSS, JS)", command: "html" });
