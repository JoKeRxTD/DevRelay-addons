# Saved locations

Named coordinates for each project, kept in `.devrelay/locations.json` so you can commit them and share them with your team.

- **Locations tab** (right sidebar): search, groups and notes. Each location can be inserted at the cursor, copied, teleported to, edited or deleted.
- **Save from cursor:** saves the `vector3(…)`, `vector4(…)` or `{ x =, y =, z = }` under the cursor or in the selection. Also in the editor's right-click menu, next to **Teleport to this position**.
- **F9 captures:** positions captured in game (with the in-game link on) show at the top of the tab to save. Turn on **Save every F9 capture** in Settings to save them straight away.
- **Autocomplete:** type `loc:` in a Lua file to insert a saved location. **Insert as** (Settings) picks vector4, vector3 or a Lua table.
- **Teleport** moves the first player on the server (needs the server running with the in-game link).

Permissions: read and change project files (only `.devrelay/locations.json` is written), the FiveM server (teleport and F9 captures), and the clipboard.
