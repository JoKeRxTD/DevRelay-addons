# Framework bridge

Makes a resource work on Qbox, ESX and QBCore without changing its code for each one.

Right-click a resource folder in the Explorer and choose **Add framework bridge** (or run **Framework bridge: Add to resource** from the Command Palette with a file of the resource open). It adds:

- `bridge/init.lua`: finds the framework (`qbx_core`, `es_extended` or `qb-core`), ox_inventory and ox_lib when the resource starts.
- `bridge/server.lua`: `Bridge.GetPlayer`, `GetIdentifier`, `GetName`, `GetJob`, `GetMoney`, `AddMoney`, `RemoveMoney` (only when the player has enough), `AddItem`, `RemoveItem`, `GetItemCount` and `Notify`.
- `bridge/client.lua`: `Bridge.GetPlayerData`, `GetJob`, `IsLoaded`, `Notify`, `OnPlayerLoaded` and `OnJobUpdate`.

Jobs come back in one shape on every framework: `{ name, label, grade, gradeLabel, onDuty }`. The three files are added to `fxmanifest.lua` before your own scripts. Nothing is changed when the resource already has these files.

If the `bridge` folder doesn't exist yet, the addon makes it with a Node.js command in the terminal (DevRelay asks before running it).

Permissions: read and change project files, run a command in the terminal.
