/* @include lua.js */
/* @include fivem-scan.js */
/* @include runner.js */
/* @include analyze.js */
DRRunner.start({ id: "security", label: "Security checks", analyze: SecurityChecks.analyze });
