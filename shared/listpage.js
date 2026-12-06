/* Shared sidebar list for addons: search box, "only problems" filter, optional tabs, and items
   with badges, problems and clickable file locations. Needs DRLua, DRRunner and ui.css.
   DRList.mount({
     placeholder, tabs?: [{ id, label }], problemsLabel?,
     analyze(project, settings), load?(project), onSave?(project, e),
     summary(result) -> text,
     items(result, tab) -> [{ title, mono?, badges?: [{ text, cls }], text?, problems?: [], sections?: [{ label, refs: [{ rel, line, side?, note? }], empty? }], search, actions?: [{ label, run }] }],
     empty(result, tab) -> text
   }) */
(function (root) {
  "use strict";
  var esc = root.DRLua.escapeHtml;
  function mount(opts) {
    document.body.insertAdjacentHTML("afterbegin",
      '<div class="row"><input id="dl-q" class="grow" type="search" placeholder="' + esc(opts.placeholder || "Filter") + '" aria-label="Filter"><button id="dl-rescan" title="Read the project again">Rescan</button></div>' +
      (opts.tabs ? '<div class="tabs" role="tablist">' + opts.tabs.map(function (t, i) { return '<button role="tab" data-tab="' + esc(t.id) + '" aria-selected="' + (i === 0) + '">' + esc(t.label) + "</button>"; }).join("") + "</div>" : "") +
      '<div class="toolbar"><label class="check small"><input id="dl-problems" type="checkbox"> ' + esc(opts.problemsLabel || "Only problems") + '</label></div>' +
      '<p id="dl-summary" class="muted small">Reading the project…</p><ul id="dl-list" class="list"></ul>');
    var $ = function (id) { return document.getElementById(id); };
    var result = null, tab = opts.tabs ? opts.tabs[0].id : null, actions = [];
    function ref(r) {
      return '<li><button class="link mono small" title="' + esc(r.rel + ":" + (r.line || 1)) + '" data-rel="' + esc(r.rel) + '" data-line="' + (r.line || 1) + '">' + root.DRLua.refLabel(r.rel, r.line || 1) + "</button>" +
        (r.side ? ' <span class="badge ' + esc(r.side) + '">' + esc(r.side === "unknown" ? "?" : r.side) + "</span>" : "") + (r.note ? ' <span class="muted small">' + esc(r.note) + "</span>" : "") + "</li>";
    }
    function render(r, error) {
      if (error) { $("dl-summary").textContent = String(error && error.message || error); return; }
      if (r) result = r;
      if (!result) return;
      var q = $("dl-q").value.trim().toLowerCase(), only = $("dl-problems").checked;
      var items = opts.items(result, tab).filter(function (it) { return (!q || String(it.search || it.title).toLowerCase().indexOf(q) >= 0) && (!only || (it.flagged != null ? it.flagged : !!(it.problems && it.problems.length))); });
      $("dl-summary").textContent = opts.summary(result, tab);
      actions = [];
      var shown = items.slice(0, 400);
      $("dl-list").innerHTML = shown.length ? shown.map(function (it) {
        var acts = (it.actions || []).map(function (a) { actions.push(a.run); return '<button data-act="' + (actions.length - 1) + '">' + esc(a.label) + "</button>"; }).join("");
        return '<li class="item"><div class="title' + (it.mono ? " mono" : "") + '">' + esc(it.title) +
          (it.badges || []).map(function (b) { return ' <span class="badge ' + esc(b.cls || "") + '">' + esc(b.text) + "</span>"; }).join("") + "</div>" +
          (it.text ? '<div class="small">' + esc(it.text) + "</div>" : "") +
          (it.problems || []).map(function (p) { return '<p class="problem">' + esc(p) + "</p>"; }).join("") +
          (it.sections || []).map(function (s) {
            return '<div class="label muted">' + esc(s.label) + " (" + s.refs.length + ")</div>" +
              (s.refs.length ? '<ul class="refs">' + s.refs.slice(0, 30).map(ref).join("") + (s.refs.length > 30 ? '<li class="muted small">…and ' + (s.refs.length - 30) + " more</li>" : "") + "</ul>" : '<p class="muted small">' + esc(s.empty || "None") + "</p>");
          }).join("") +
          (acts ? '<div class="toolbar">' + acts + "</div>" : "") + "</li>";
      }).join("") + (items.length > shown.length ? '<li class="muted small">Showing the first 400. Filter to see more.</li>' : "") : '<li class="empty muted">' + esc(opts.empty(result, tab)) + "</li>";
    }
    var runner = root.DRRunner.page({ analyze: opts.analyze, load: opts.load, onSave: opts.onSave, render: render, delay: 0 });
    document.body.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.rel) devrelay.openFile(b.dataset.rel, +b.dataset.line);
      else if (b.dataset.act != null) Promise.resolve(actions[+b.dataset.act]()).catch(function (err) { $("dl-summary").textContent = String(err && err.message || err); });
      else if (b.dataset.tab) { tab = b.dataset.tab; document.querySelectorAll("[data-tab]").forEach(function (x) { x.setAttribute("aria-selected", x === b); }); render(); }
    });
    $("dl-q").addEventListener("input", function () { render(); });
    $("dl-problems").addEventListener("input", function () { render(); });
    $("dl-rescan").onclick = function () { $("dl-summary").textContent = "Reading the project…"; runner.scan(); };
    return { runner: runner, render: render, setSummary: function (t) { $("dl-summary").textContent = t; } };
  }
  root.DRList = { mount: mount };
})(typeof window !== "undefined" ? window : globalThis);
