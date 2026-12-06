# Locale checker

Compares the locale keys your code uses with the keys each language file defines.

- **Supports** ESX (`Locales['en'] = { … }` with `_U` / `TranslateCap`), QBCore (`local Translations = { … }` with `Lang:t('a.b')`, nested keys joined with dots) and ox_lib (`locales/en.json` with `locale('key')`).
- **Problems:** a warning where the code uses a key no language file defines, with a "Did you mean" for close names. An info note at the top of a language file that is missing keys other languages have, and on keys nothing uses (can be turned off in Settings; skipped for resources that build keys at runtime).
- **Locales tab** (right sidebar): every resource with its languages, the keys each one is missing, and where undefined keys are used.
- **Status bar:** the number of resources and missing keys.

Language files are found in `locales/`, `locale/`, `lang/`, `languages/` and `translations/` folders.

Permissions: read project files.
