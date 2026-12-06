/* @include lua.js */
/* @include fivem-scan.js */
/* @include runner.js */
/* @include analyze.js */
DRRunner.start({ id: "locales", label: "Locale checker", analyze: LocaleChecker.analyze, load: LocaleChecker.load, onSave: LocaleChecker.onSave });
