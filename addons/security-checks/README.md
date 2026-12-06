# Security checks

Finds common ways FiveM resources get exploited, and shows them in Problems and the **Security** tab.

| Check | What it looks for |
|---|---|
| Uses a value sent by the client | A server `RegisterNetEvent` handler that passes one of its parameters into `AddMoney`, `AddItem`, `addInventoryItem`, `SetJob` and similar. A cheater can trigger the event with any amount or item. |
| No check before a reward | A server event that gives money, items or a job before any `if`. Anyone can trigger it as often as they like. (A note; a warning in Strict mode.) |
| Trusts a player id from the client | A server event that uses a parameter like `target` or `playerId` in `GetPlayer`, `DropPlayer` or `TriggerClientEvent` instead of `source`. |
| SQL built from strings | `MySQL.*` or `exports.oxmysql` queries built with `..` or `string.format`. Use `?` placeholders. |
| Runs a command or code built at runtime | `ExecuteCommand` on the server, or `load()`, with a value built at runtime. |
| Discord webhook in the code | A webhook URL in a client or shared file (players can read those), or anywhere in the code. |
| Private data sent to every player | `TriggerClientEvent(name, -1, …)` that sends identifiers, licenses, IPs, tokens or similar. |

These are hints, not proof: read the code at each location. Only names written as strings and inline handler functions are checked.

Permissions: read project files.
