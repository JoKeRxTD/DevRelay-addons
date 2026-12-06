/* @include lua.js */
/* @include runner.js */
/* @include natives.js */
var settings = {};
function readSettings() { return devrelay.getSettings().then(function (s) { settings = s || {}; }).catch(function () {}); }
readSettings();
devrelay.on("settings", readSettings);
DRRunner.start({ id: "natives", label: "Natives docs", analyze: Natives.analyze, load: function () { return Natives.load(); } });

devrelay.registerHoverProvider("lua", async function (ctx) {
  var word = ctx.word;
  if (!word || !/^[A-Z]|^N_0x|^0x/i.test(word)) return null;
  var before = ctx.lineText.slice(0, ctx.column - 1).match(/([\w]*)$/)[1], start = ctx.column - 1 - before.length;
  if (start > 0 && /[.:]/.test(ctx.lineText[start - 1]) && !/^0x/i.test(word)) return null;
  await Natives.load();
  var found = Natives.find(word);
  if (!found) return null;
  if (settings.gtaComments !== false && found.some(function (x) { return x.ns !== "CFX"; })) {
    await Promise.race([Natives.loadComments().catch(function () {}), new Promise(function (r) { setTimeout(r, 4000); })]);
  }
  return { contents: Natives.markdown(found, settings.gtaComments !== false) };
});

devrelay.registerCompletionProvider("lua", async function (ctx) {
  if (settings.complete === false) return [];
  var before = ctx.lineText.slice(0, ctx.column - 1), m = /(^|[^\w.:])([A-Z][A-Za-z0-9]{2,}|N_0x\w*)$/.exec(before);
  if (!m) return [];
  if ((before.match(/['"]/g) || []).length % 2) return [];
  await Natives.load();
  var seen = {};
  return Natives.search(m[2], null, 80).filter(function (x) { return seen[x.lua] ? false : (seen[x.lua] = 1); }).map(function (x) {
    var all = Natives.find(x.lua) || [x];
    return { label: x.lua, insertText: x.lua, detail: Natives.signature(x) + " · " + Natives.SIDE[Natives.sideOf(all)], documentation: Natives.markdown(all, false), kind: "function" };
  });
});
