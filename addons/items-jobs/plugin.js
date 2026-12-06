/* @include lua.js */
/* @include fivem-scan.js */
/* @include runner.js */
/* @include analyze.js */
var itemsRunner = DRRunner.start({
  id: "items", label: "Items and jobs", load: ItemsJobs.load, onSave: ItemsJobs.onSave,
  analyze: function (project, settings) {
    var r = ItemsJobs.analyze(project, settings);
    if (settings && settings.warnUnknown === false) r.problems = [];
    return r;
  },
});
devrelay.registerCompletionProvider("lua", function (ctx) { return ItemsJobs.complete(itemsRunner.state.result, ctx); }, ["'", '"']);
devrelay.registerHoverProvider("lua", function (ctx) { return ItemsJobs.hover(itemsRunner.state.result, ctx); });
