/* @include lua.js */
/* @include fivem-scan.js */
/* @include runner.js */
/* @include analyze.js */
var sqlRunner = DRRunner.start({
  id: "sql", label: "SQL schema", load: SqlSchema.load, onSave: SqlSchema.onSave,
  analyze: function (project, settings) {
    var r = SqlSchema.analyze(project, settings);
    if (settings && settings.check === false) r.problems = [];
    return r;
  },
});
devrelay.registerCompletionProvider("lua", function (ctx) { return SqlSchema.complete(sqlRunner.state.result, ctx); }, [" ", "`", ",", "("]);
devrelay.registerHoverProvider("lua", function (ctx) { return SqlSchema.hover(sqlRunner.state.result, ctx); });
