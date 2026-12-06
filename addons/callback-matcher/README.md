# Callback matcher

Finds every ox_lib, QBCore and ESX callback in the project and pairs each registration with the code that triggers it.

- **Problems:** a warning on triggers with no matching registration on the right side (with a "Did you mean" for near names), on callbacks registered twice on the same side, and an info note on registrations nothing triggers (can be turned off in Settings).
- **Callbacks tab** (right sidebar): every callback with where it is registered and triggered. Click a location to open it. Filter by name, framework or problems only.
- **Status bar:** the number of callbacks and problems. Click for a summary.
- The side of each file comes from `fxmanifest.lua` (client_scripts, server_scripts, shared_scripts), or from the path (client/, server/, cl_, sv_) when the manifest does not list it.

Recognised calls: `lib.callback.register`, `lib.callback`, `lib.callback.await`, `QBCore.Functions.CreateCallback` / `TriggerCallback` / `CreateClientCallback` / `TriggerClientCallback`, `ESX.RegisterServerCallback` / `TriggerServerCallback` / `RegisterClientCallback` / `TriggerClientCallback`. Only names written as strings can be matched.

Permissions: read project files.
