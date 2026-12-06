# Performance hints

Finds Lua code that slows the game or the server, and shows it in Problems and the **Performance** tab.

In loops that run every frame (`while … do` with `Wait(0)`):

- **Slow natives** like `GetGamePool`, `GetActivePlayers` or `GetClosestVehicle` (warning).
- **`PlayerPedId()`** read every frame instead of once (hint).
- **Network events** sent every frame, outside any `if` (warning).
- **Exports** called every frame, **`GetHashKey('name')`** with a fixed name, **`print()`**, and **files read** every frame.
- **Distance loops that never sleep**: a loop that checks a distance with `Wait(0)` and could sleep longer when the player is far away.

Anywhere:

- **`GetDistanceBetweenCoords` and `Vdist`**, which are slower than `#(a - b)` with vectors.
- **Database queries inside `for` and `while` loops** in server code: one query per step instead of one for all rows.

These are hints: some loops have to run every frame (drawing markers or text, reading controls).

Permissions: read project files.
