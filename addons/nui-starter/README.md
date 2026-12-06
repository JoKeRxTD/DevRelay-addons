# NUI starter

Adds a working NUI page to a resource. Right-click a resource folder in the Explorer and choose **Add NUI page (React + Mantine)** or **Add NUI page (HTML, CSS, JS)**, or run the commands from the Command Palette with a file of the resource open.

**React + TypeScript + Mantine** (in `web/`): Vite, React 18 and Mantine 7, dark theme, `useNuiEvent` for `SendNUIMessage`, `fetchNui` for NUI callbacks (with mock data in the browser), `debugData` to fake game messages, and a transparent page. `npm start` runs it in a browser on port 3001; `npm run build` writes `web/build`, which the game loads. After adding it, DevRelay offers to run `npm install` and `npm run build` (it asks first). Run **NUI starter: Install and build** any time later.

**HTML, CSS and JS** (in `html/`): the same example with no build step.

Both add `client/nui.lua`: `/<resource>:ui` opens and closes the page, the `hideFrame` and `getClientData` callbacks, and `OpenUI` / `CloseUI` exports. `fxmanifest.lua` gets `ui_page`, the `files` entries and the client script. Nothing is changed when the resource already has a `ui_page` or any of the files.

Missing folders are made with a Node.js command in the terminal (DevRelay asks before running it).

Permissions: read and change project files, run commands in the terminal.
