// True in a normal browser, false inside the game.
const isBrowser = !window.invokeNative;
const resource = window.GetParentResourceName ? window.GetParentResourceName() : "__RESOURCE__";
const app = document.getElementById("app");

// Calls a RegisterNUICallback in the client scripts and returns what it passes to cb().
async function fetchNui(name, data, mock) {
  if (isBrowser) return mock;
  const resp = await fetch(`https://${resource}/${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(data || {}),
  });
  return resp.json();
}

function setVisible(show) {
  app.classList.toggle("hidden", !show);
}
function close() {
  if (isBrowser) setVisible(false);
  else fetchNui("hideFrame");
}

// SendNUIMessage({ action = '...', data = ... }) from the client scripts arrives here.
window.addEventListener("message", (event) => {
  const { action, data } = event.data || {};
  if (action === "setVisible") setVisible(data);
});

document.getElementById("close").addEventListener("click", close);
document.getElementById("coordsBtn").addEventListener("click", async () => {
  const c = await fetchNui("getClientData", null, { x: 100, y: 200, z: 30 });
  document.getElementById("coords").textContent = `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}`;
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !app.classList.contains("hidden")) close();
});

if (isBrowser) {
  document.body.classList.add("browser");
  setVisible(true);
}
