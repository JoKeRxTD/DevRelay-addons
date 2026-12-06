# DevRelay addons

Official addons for [DevRelay](https://github.com/JoKeRxTD/DevRelay-releases). Install them from DevRelay: open the Command Palette and choose **Addon marketplace** (or Extensions → Addon marketplace). Install an addon once, then turn it on in the projects that need it.

| Addon | What it does |
|---|---|
| Callback matcher | Pairs ox_lib, QBCore and ESX callbacks with the code that triggers them, and flags the ones that don't match. |
| Saved locations | Named coordinates per project, from the code or F9 captures. Insert, copy or teleport. |
| Resource docs generator | Writes a README for a resource: exports, events, commands, callbacks, Config and dependencies. |
| Commands & keybinds map | Every command and key mapping in the project, with duplicate commands and clashing keys flagged. |

## How the marketplace works

DevRelay reads `index.json` from this repository. Each addon has a zip in `dist/` and its SHA-256 in the index. DevRelay downloads the zip, checks the SHA-256 and only installs it when they match.

## Building

```
node build.cjs
```

This zips every folder in `addons/` into `dist/<id>-<version>.zip` and rewrites `index.json`. Files in `shared/` are added to the addons that use them. Bump `version` in an addon's `plugin.json` to publish an update. Then commit `addons/`, `dist/` and `index.json` together.

`addon.json` in an addon folder adds marketplace details: `tags`, `minApp` (the oldest DevRelay version it works with) and `changes` (what's new, shown with updates).
