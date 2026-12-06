# Natives docs

Every CFX and GTA V native, right in the editor.

- **Hover** a native in a Lua file (`GetEntityCoords`, `N_0x…`, or a hash in `Citizen.InvokeNative(0x…)`) to see its signature, where it runs (client, server or both), its namespace, its hash and a link to docs.fivem.net. GTA V natives also show their description, loaded once from [alloc8or/gta5-nativedb-data](https://github.com/alloc8or/gta5-nativedb-data) (can be turned off in Settings).
- **Completion:** start typing a native name (3 letters or more) and pick it from the list, with its signature.
- **Problems:** a warning when a client-only native is used in a server script, or a server-only native in a client script. Functions your project defines with the same name are skipped.
- **Natives tab** (right sidebar): search by name, hash or namespace, filter by side, insert a name or copy its docs link.

The native list (`natives-data.js`) holds signatures only and is updated with `node tools/natives.cjs` in the addons repo.

Permissions: read project files, connect to raw.githubusercontent.com (for the GTA V descriptions).
