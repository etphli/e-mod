// Interface chrome: slide-out panels, environment list, quantity presets,
// tally state and keyboard shortcuts. Talks to src.js only through the DOM
// contracts it already exposes (#environment change events, #quantity,
// #modes buttons, #state text), so the simulation code stays untouched.
const $ = (id) => document.getElementById(id);
const narrow = matchMedia("(max-width: 720px)");

/* ---------- Panels ---------- */
const toggles = [...document.querySelectorAll("[data-panel]")];
const panelOf = (btn) => $(btn.getAttribute("aria-controls"));
const sideOf = (panel) => (panel.classList.contains("left") ? "left" : "right");

function setPanel(btn, open) {
  const panel = panelOf(btn);
  btn.setAttribute("aria-expanded", open);
  panel.classList.toggle("open", open);
  panel.inert = !open;
}

function openPanel(btn, { focus = false } = {}) {
  const side = sideOf(panelOf(btn));
  for (const other of toggles) {
    if (other === btn) continue;
    // One panel per side; on small screens, one panel at a time.
    if (sideOf(panelOf(other)) === side || narrow.matches)
      setPanel(other, false);
  }
  setPanel(btn, true);
  if (focus) panelOf(btn).querySelector(".close")?.focus();
}

function closePanel(btn) {
  setPanel(btn, false);
}

const isOpen = (btn) => btn.getAttribute("aria-expanded") === "true";
const togglePanel = (btn, opts) =>
  isOpen(btn) ? closePanel(btn) : openPanel(btn, opts);

toggles.forEach((btn) => btn.addEventListener("click", () => togglePanel(btn)));

document.querySelectorAll("[data-close]").forEach((x) =>
  x.addEventListener("click", () => {
    const panel = x.closest(".panel");
    const btn = toggles.find((b) => panelOf(b) === panel);
    closePanel(btn);
    btn.focus();
  }),
);

narrow.addEventListener("change", () => {
  // Leaving wide layout with two panels open: keep only the most recent one.
  const open = toggles.filter(isOpen);
  if (narrow.matches && open.length > 1) open.slice(0, -1).forEach(closePanel);
});

/* ---------- Environment list (mirrors the select src.js fills) ---------- */
const select = $("environment");
const list = $("environments");

function buildEnvironments() {
  if (!select.options.length || list.querySelector("input")) return;
  [...select.options].forEach((opt, i) => {
    const label = document.createElement("label");
    label.className = "env";
    label.innerHTML =
      '<input type="radio" name="env"><span class="env-num"></span><span class="env-name"></span>';
    const input = label.querySelector("input");
    input.value = opt.value;
    input.checked = select.value === opt.value;
    label.querySelector(".env-num").textContent = String(i + 1).padStart(
      2,
      "0",
    );
    label.querySelector(".env-name").textContent = opt.textContent;
    input.addEventListener("change", () => {
      if (!input.checked) return;
      select.value = input.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    list.append(label);
  });
}
select.addEventListener("input", () => {
  for (const input of list.querySelectorAll("input"))
    input.checked = input.value === select.value;
});
new MutationObserver(buildEnvironments).observe(select, { childList: true });
buildEnvironments();

/* ---------- Quantity presets ---------- */
const quantity = $("quantity");
const presets = document.querySelector(".presets");
const syncPresets = () =>
  [...presets.children].forEach((b) =>
    b.setAttribute("aria-pressed", b.dataset.n === String(quantity.value)),
  );
[1, 10, 50, 200].forEach((n) => {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.n = n;
  b.textContent = "×" + n;
  b.setAttribute("aria-label", "Quantity " + n);
  b.addEventListener("click", () => {
    quantity.value = n;
    quantity.dispatchEvent(new Event("change"));
    syncPresets();
  });
  presets.append(b);
});
// src.js updates the value via the stepper buttons and change handler.
["input", "change"].forEach((t) => quantity.addEventListener(t, syncPresets));
["minus", "plus"].forEach((id) =>
  $(id).addEventListener("click", () => queueMicrotask(syncPresets)),
);
syncPresets();

/* ---------- Tally lamp follows the paused state ---------- */
const state = $("state");
const syncTally = () =>
  document.body.classList.toggle(
    "paused",
    state.textContent.trim() === "PAUSED",
  );
new MutationObserver(syncTally).observe(state, {
  childList: true,
  characterData: true,
  subtree: true,
});

/* ---------- Mode buttons get shortcut hints once src.js creates them ---------- */
// Each mode button shows its number key in the corner (1 Orbit, 2 Place, ...).
const modes = $("modes");
const labelModes = () =>
  [...modes.children].forEach((b, i) => {
    if (b.querySelector(".key")) return;
    const n = String(i + 1);
    b.setAttribute("aria-keyshortcuts", n);
    b.title = b.textContent.trim() + " (" + n + ")";
    const key = document.createElement("kbd");
    key.className = "key";
    key.setAttribute("aria-hidden", "true");
    key.textContent = n;
    b.append(key);
  });
new MutationObserver(labelModes).observe(modes, { childList: true });
labelModes();

/* ---------- Keyboard ---------- */
const byPanel = (name) => toggles.find((b) => b.dataset.panel === name);
// Fields that take typed characters. Radios, checkboxes, sliders and buttons
// still get shortcuts so keyboard users can move between them and the scene.
const typing = (t) =>
  t instanceof Element &&
  (t.isContentEditable ||
    t.matches(
      "textarea, select, input:not([type=radio], [type=checkbox], [type=range], [type=button], [type=submit], [type=reset])",
    ));
window.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey)
    return;
  const t = e.target;
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "Escape") {
    const open = toggles.filter(isOpen);
    if (!open.length) return;
    const focusedIn =
      t instanceof Node && open.find((b) => panelOf(b).contains(t));
    open.forEach(closePanel);
    if (focusedIn) focusedIn.focus();
    return;
  }
  if (typing(t)) return;
  const k = e.key.toLowerCase();
  const panel = { l: "library", e: "environment", p: "physics" }[k];
  if (panel) {
    e.preventDefault();
    togglePanel(byPanel(panel));
  } else if (e.key === "/") {
    // Jump straight to object search.
    const search = $("lib-search");
    if (!search) return;
    e.preventDefault();
    openPanel(byPanel("library"));
    search.focus();
    search.select();
  } else if (/^[1-9]$/.test(e.key) && modes.children[+e.key - 1]) {
    e.preventDefault();
    modes.children[+e.key - 1].click();
  } else if (e.key === "?") {
    e.preventDefault();
    $("help").click();
  }
});
