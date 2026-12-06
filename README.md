# DevRelay addons

Official addons for [DevRelay](https://github.com/JoKeRxTD/DevRelay-releases). Install them from DevRelay: open the Command Palette and choose **Addon marketplace** (or Extensions → Addon marketplace). Install an addon once, then turn it on in the projects that need it.

| Addon | What it does |
|---|---|
| Callback matcher | Pairs ox_lib, QBCore and ESX callbacks with the code that triggers them, and flags the ones that don't match. |
| Saved locations | Named coordinates per project, from the code or F9 captures. Insert, copy or teleport. |
| Resource docs generator | Writes a README for a resource: exports, events, commands, callbacks, Config and dependencies. |
| Commands & keybinds map | Every command and key mapping in the project, with duplicate commands and clashing keys flagged. |
| Event matcher | Pairs TriggerServerEvent / TriggerClientEvent with their handlers. Flags events nothing listens for, typos, wrong sides and missing RegisterNetEvent. |
| Security checks | Server events that trust values from the client, SQL built from strings, ExecuteCommand and load() with outside input, webhooks in client files. |
| Performance hints | Slow work in loops that run every frame, slow distance checks, network events every frame and database queries inside loops. |
| Locale checker | Locale keys used but not defined, keys missing from some languages and unused keys (ESX, QBCore, ox_lib). |
| Items and jobs | Completion and hovers for item, job and gang names (ox_inventory, QBCore, Qbox, ESX SQL), with warnings for unknown names. |
| Natives docs | Hovers and completion for every CFX and GTA V native, and warnings for natives used on the wrong side. |
| SQL schema browser | Tables and columns from your .sql files: browse them, complete them in queries and catch typos. |
| Framework bridge | Adds Bridge.* functions to a resource that work on Qbox, ESX and QBCore (players, jobs, money, items, notifications). |
| NUI starter | Adds a NUI page to a resource: React + TypeScript + Mantine (Vite) or plain HTML, CSS and JS, with the Lua side. |

## How the marketplace works

DevRelay reads `index.json` from this repository. Each addon has a zip in `dist/` and its SHA-256 in the index. DevRelay downloads the zip, checks the SHA-256 and only installs it when they match.

## Building

```
node build.cjs
```

This zips every folder in `addons/` into `dist/<id>-<version>.zip` and rewrites `index.json`. Files in `shared/` are added to the addons that use them. Bump `version` in an addon's `plugin.json` to publish an update. Then commit `addons/`, `dist/` and `index.json` together.

An addon's `templates/` folder is not zipped as files: `/* @templates */` in a script becomes `var TEMPLATES = { path: text }`. Plugin pages are sandboxed and can't `fetch()` their own files, so data they need goes into scripts (Natives docs ships its list as `natives-data.js`; refresh it with `node tools/natives.cjs`).

`addon.json` in an addon folder adds marketplace details: `tags`, `minApp` (the oldest DevRelay version it works with) and `changes` (what's new, shown with updates).
