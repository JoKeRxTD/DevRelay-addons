# Event matcher

Pairs every `TriggerServerEvent`, `TriggerClientEvent` and `TriggerEvent` with the handlers that receive it.

- **Problems:** a warning when nothing in the project listens for an event you trigger (with a "Did you mean" for close names), when the only handler is on the other side, and when a handler uses `AddEventHandler` without `RegisterNetEvent`, so the event can't arrive over the network. An info note on network events nothing triggers (can be turned off in Settings).
- **Events tab** (right sidebar): every event with where it is listened for and triggered. Click a location to open it.
- **Status bar:** the number of events and problems.

Only events this project owns are checked: ones it listens for, or whose prefix is the name of a resource in the project (`garage:open` when there is a `garage` resource). Game events and framework events (esx, QBCore, ox_lib…) from outside the project are listed but not flagged. The latent variants (`TriggerLatentServerEvent`, `TriggerLatentClientEvent`) are included.

Permissions: read project files.
