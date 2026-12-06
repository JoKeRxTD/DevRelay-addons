# Items and jobs

Knows the items, jobs and gangs of your server and helps you type them.

- **Completion:** type a quote inside `AddItem`, `RemoveItem`, `Search`, `GetItemCount`, `addInventoryItem`, `HasItem`, `CreateUseableItem`, `items = '…'`, `job.name == '…'`, `SetJob`, `groups = { … }` and similar, and pick from the real names, with the label and weight.
- **Hover** an item or job name in a string to see its label, weight, description or grades and where it is defined.
- **Problems:** a warning on item, job and gang names that aren't defined, with a "Did you mean" for close names. Names starting with `WEAPON_` and money accounts are skipped. Can be turned off in Settings.
- **Items & jobs tab** (right sidebar): every item, job and gang with where it is defined and used, and an Insert button.

Reads `ox_inventory/data/items.lua`, `qb-core/shared/items.lua`, `shared/jobs.lua` and `shared/gangs.lua` (QBCore and Qbox), and `INSERT INTO items / jobs / job_grades` in `.sql` files (ESX).

Permissions: read project files.
