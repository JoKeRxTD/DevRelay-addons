# Commands & keybinds map

Every chat command and key mapping in the project in one place, with clashes flagged.

- **Commands tab** (right sidebar): each command with its side, whether it is restricted, its help text, default key, resource and where it is defined. The **Keys** view lists key mappings sorted by key. Click a location to open it. Filter by text, side, or clashes only.
- **Problems:** a warning when the same command is registered in more than one place on the same side, and when two key mappings share a default key. An info note when a `RegisterKeyMapping` has no matching `RegisterCommand`.
- **Status bar:** the number of commands, key mappings and clashes. Click it for a short list.

Recognised: `RegisterCommand`, `RegisterKeyMapping`, `lib.addCommand`, `lib.addKeybind`, `QBCore.Commands.Add` and `ESX.RegisterCommand`. Only names written as strings are found.

Permissions: read project files.
