# Resource docs generator

Writes a README.md for a FiveM resource from its code, so other developers (and future you) can see what it offers at a glance.

Right-click a resource folder (or any file in it) in the Explorer and choose **Generate resource README**, or run **Resource docs: Generate README for this resource** from the Command Palette with a file of the resource open.

The README gets:

- **Overview** from fxmanifest.lua: description, version, author, fx_version, game, UI page and how many client, server and shared files there are.
- **Dependencies**: listed in the manifest, loaded with `@resource/…`, and detected from code (oxmysql, ox_lib, QBCore, ESX, and any `exports['…']` it calls).
- **Exports** with their side and where they are defined.
- **Commands** with side, restricted, help text and default key, and other **key mappings**.
- **Events**: network events it listens for, local handlers, and events it sends to other resources.
- **Callbacks** (ox_lib, QBCore, ESX) and **Config** options with their default values.

The generated part sits between `<!-- devrelay-docs:start -->` and `<!-- devrelay-docs:end -->`. Generating again only replaces that part, so anything you write above or below it stays. A README without the markers gets the section added at the end.

Permissions: read and change project files (it only writes README.md in the resource folder).
