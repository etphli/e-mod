// Searchable object catalog for the Library drawer.
//
//   setupLibrary(items, onSelect, { initial = 0 } = {})
//
// items:    array in index order of { name, category, kg, path, thumbnail? }.
//           `thumbnail` is an optional image URL; rows without one (or whose
//           image fails to load) show a lettered tile instead.
// onSelect: called synchronously with the item index whenever the user picks
//           an object. It is also called once for `initial` during setup so
//           the scene and the drawer agree on the selection from the start.
//
// Returns { select(index), selected } — `select` updates the drawer and calls
// onSelect, so other code (a shortcut, a restored session) can drive it too.
//
// The list is windowed: only the rows in view (plus a small margin) exist in
// the DOM, so a 1,000+ item catalog scrolls as cheaply as an 8 item one.

const ROW = 52; // px; must match .lib-row height in style.css
const OVERSCAN = 6;
const nf = new Intl.NumberFormat("en");

/* ---------- Formatting ---------- */
export function formatWeight(kg) {
  if (!Number.isFinite(kg) || kg <= 0) return "—";
  if (kg < 1) {
    const g = kg * 1000;
    if (g < 0.1) return nf.format(Math.round(g * 1000)) + " mg";
    return (g < 10 ? trim(g.toFixed(1)) : nf.format(Math.round(g))) + " g";
  }
  if (kg < 100) return trim(kg.toFixed(1)) + " kg";
  return nf.format(Math.round(kg)) + " kg";
}
const trim = (s) => s.replace(/\.0$/, "");

/* ---------- Search ---------- */
const fold = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Optimal string alignment distance (Levenshtein plus adjacent swaps),
// abandoned early once it exceeds `max`.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null,
    prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (
        prev2 &&
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      )
        v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

// True when every letter of `q` appears in `w` in order (e.g. "peguin" in
// "penguin"), with the first letters matching.
function subsequence(q, w) {
  if (q[0] !== w[0]) return false;
  let i = 0;
  for (const c of w) if (c === q[i]) i++;
  return i === q.length;
}

// Score one query token against an item; 0 means no match.
function scoreToken(t, it) {
  if (it.name === t) return 100;
  if (it.name.startsWith(t)) return 85;
  if (it.words.some((w) => w.startsWith(t))) return 72;
  if (it.name.includes(t)) return 58;
  if (it.cat.startsWith(t) || it.catWords.some((w) => w.startsWith(t)))
    return 40;
  if (t.length <= 3) return 0;
  let best = 0;
  const max = t.length <= 4 ? 1 : 2;
  for (const w of it.words) {
    // Compare against the whole word and a same-length prefix, so typos in a
    // partly typed word ("peng" → "pemg") still find it.
    const d = Math.min(
      distance(t, w, max),
      w.length > t.length ? distance(t, w.slice(0, t.length), max) : max + 1,
    );
    if (d <= max) best = Math.max(best, 34 - d * 8);
    else if (t.length >= 4 && subsequence(t, w)) best = Math.max(best, 20);
  }
  return best;
}

/* ---------- Markup helpers ---------- */
const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "?";
// A stable hue per category so fallback tiles group visually.
const hueOf = (s) => {
  let x = 0;
  for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return x % 360;
};

function thumb(item, cls) {
  const box = h("span", "lib-thumb " + cls);
  box.style.setProperty("--hue", hueOf(item.category || ""));
  box.dataset.initials = initials(item.name);
  if (item.thumbnail) {
    const img = h("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.src = item.thumbnail;
    img.onerror = () => img.remove(); // fall back to the lettered tile
    box.append(img);
  }
  return box;
}

const SEARCH_ICON =
  '<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></svg>';
const X_ICON =
  '<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

/* ---------- Library ---------- */
export function setupLibrary(items, onSelect, { initial = 0 } = {}) {
  const root = document.getElementById("library");
  root.replaceChildren();
  root.classList.add("lib");

  const data = items.map((raw, index) => {
    const name = String(raw.name ?? "Object " + (index + 1));
    const category = String(raw.category ?? "");
    const n = fold(name),
      c = fold(category);
    return {
      index,
      label: name,
      category,
      kg: Number(raw.kg),
      meters: Number(raw.meters),
      thumbnail: raw.thumbnail || "",
      name: n,
      words: n.split(" ").filter(Boolean),
      cat: c,
      catWords: c.split(" ").filter(Boolean),
    };
  });

  /* Selected object readout */
  const card = h("div", "lib-current");
  card.setAttribute("aria-live", "polite");
  let cardThumb = h("span");
  const cardText = h("div", "lib-current-text");
  const cardName = h("strong", "lib-current-name");
  const cardCat = h("span", "lib-current-cat");
  const scale = h("div", "lib-scale");
  const scaleValue = h("b", "lib-scale-value");
  scale.append(h("span", "lib-scale-label", "Est. weight"), scaleValue);
  cardText.append(cardName, cardCat);
  card.append(cardThumb, cardText, scale);

  /* Search */
  const search = h("div", "lib-search");
  search.setAttribute("role", "search");
  search.innerHTML = SEARCH_ICON;
  const input = h("input");
  Object.assign(input, {
    id: "lib-search",
    type: "search",
    placeholder: "Search " + nf.format(data.length) + " objects",
    autocomplete: "off",
    spellcheck: false,
  });
  input.setAttribute("aria-label", "Search objects");
  input.setAttribute("aria-controls", "lib-list");
  input.setAttribute("enterkeyhint", "done");
  const clearBtn = h("button", "lib-clear");
  clearBtn.type = "button";
  clearBtn.innerHTML = X_ICON;
  clearBtn.setAttribute("aria-label", "Clear search");
  clearBtn.hidden = true;
  const slash = h("kbd", "lib-slash", "/");
  slash.setAttribute("aria-hidden", "true");
  search.append(input, slash, clearBtn);

  /* Category filter */
  const counts = new Map();
  for (const it of data)
    if (it.category)
      counts.set(it.category, (counts.get(it.category) || 0) + 1);
  const cats = [...counts].sort((a, b) => a[0].localeCompare(b[0]));
  const chips = h("div", "lib-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Filter by category");
  const chip = (label, value, n) => {
    const b = h("button", "lib-chip");
    b.type = "button";
    b.dataset.value = value;
    b.append(h("span", null, label), h("small", null, nf.format(n)));
    b.addEventListener("click", () => {
      category = category === value && value ? "" : value;
      update({ resetScroll: true });
    });
    chips.append(b);
  };
  chip("All", "", data.length);
  cats.forEach(([c, n]) => chip(c, c, n));
  chips.hidden = cats.length < 2;

  const status = h("p", "lib-status");
  status.setAttribute("aria-live", "polite");

  /* Windowed list */
  const scroller = h("div", "lib-list");
  scroller.id = "lib-list";
  scroller.tabIndex = 0;
  scroller.setAttribute("role", "listbox");
  scroller.setAttribute("aria-label", "Objects");
  const spacer = h("div", "lib-spacer");
  scroller.append(spacer);

  const empty = h("div", "lib-empty");
  empty.hidden = true;
  const emptyText = h("p");
  const emptyBtn = h("button", "lib-empty-btn", "Show all objects");
  emptyBtn.type = "button";
  emptyBtn.addEventListener("click", () => {
    input.value = "";
    category = "";
    update({ resetScroll: true });
    input.focus();
  });
  empty.append(emptyText, emptyBtn);

  root.append(card, search, chips, status, scroller, empty);

  let query = "",
    category = "",
    results = data,
    selected = -1,
    cursor = 0; // keyboard highlight, as a position within `results`
  const rows = new Map(); // item index → row element currently mounted

  function makeRow(it) {
    const row = h("div", "lib-row");
    row.id = "lib-opt-" + it.index;
    row.setAttribute("role", "option");
    row.dataset.index = it.index;
    const text = h("span", "lib-row-text");
    text.append(h("span", "lib-row-name", it.label));
    if (it.category) text.append(h("span", "lib-row-cat", it.category));
    row.append(
      thumb(it, "sm"),
      text,
      h("span", "lib-row-kg", formatWeight(it.kg)),
    );
    return row;
  }

  function paint() {
    const top = scroller.scrollTop,
      height = scroller.clientHeight || ROW * 8;
    const from = Math.max(0, Math.floor(top / ROW) - OVERSCAN);
    const to = Math.min(
      results.length,
      Math.ceil((top + height) / ROW) + OVERSCAN,
    );
    const keep = new Set();
    for (let p = from; p < to; p++) {
      const it = results[p];
      keep.add(it.index);
      let row = rows.get(it.index);
      if (!row) {
        row = makeRow(it);
        rows.set(it.index, row);
        scroller.append(row);
      }
      row.style.transform = "translateY(" + p * ROW + "px)";
      row.setAttribute("aria-setsize", results.length);
      row.setAttribute("aria-posinset", p + 1);
      row.setAttribute("aria-selected", it.index === selected);
      row.classList.toggle("cursor", p === cursor);
    }
    for (const [i, row] of rows)
      if (!keep.has(i)) {
        row.remove();
        rows.delete(i);
      }
    const active = results[cursor];
    if (active && rows.has(active.index))
      scroller.setAttribute("aria-activedescendant", "lib-opt-" + active.index);
    else scroller.removeAttribute("aria-activedescendant");
  }

  let frame = 0;
  const schedule = () =>
    frame || (frame = requestAnimationFrame(() => ((frame = 0), paint())));
  scroller.addEventListener("scroll", schedule, { passive: true });
  new ResizeObserver(schedule).observe(scroller);

  function filter() {
    const tokens = fold(query).split(" ").filter(Boolean);
    const pool = category
      ? data.filter((it) => it.category === category)
      : data;
    if (!tokens.length) return pool;
    const scored = [];
    for (const it of pool) {
      let total = 0;
      for (const t of tokens) {
        const s = scoreToken(t, it);
        if (!s) {
          total = 0;
          break;
        }
        total += s;
      }
      if (total) scored.push([total, it]);
    }
    scored.sort((a, b) => b[0] - a[0] || a[1].label.localeCompare(b[1].label));
    return scored.map((s) => s[1]);
  }

  function update({ resetScroll = false } = {}) {
    query = input.value;
    results = filter();
    clearBtn.hidden = !query;
    slash.hidden = !!query;
    for (const b of chips.children)
      b.setAttribute("aria-pressed", b.dataset.value === category);
    const where = category ? " in " + category : "";
    const q = query.trim();
    status.textContent = q
      ? nf.format(results.length) +
        (results.length === 1 ? " match" : " matches") +
        " for “" +
        q +
        "”" +
        where
      : nf.format(results.length) + " objects" + where;
    empty.hidden = results.length > 0;
    scroller.hidden = !results.length;
    emptyText.textContent =
      "Nothing matches “" +
      q +
      "”" +
      where +
      ". Check the spelling or try a shorter name.";
    spacer.style.height = results.length * ROW + "px";
    // Keep the highlight on the selected object when it is still listed.
    const at = results.findIndex((it) => it.index === selected);
    cursor = q || at < 0 ? 0 : at;
    for (const row of rows.values()) row.remove();
    rows.clear();
    if (resetScroll) scroller.scrollTop = 0;
    paint();
  }

  function reveal(p) {
    const y = p * ROW;
    if (y < scroller.scrollTop) scroller.scrollTop = y;
    else if (y + ROW > scroller.scrollTop + scroller.clientHeight)
      scroller.scrollTop = y + ROW - scroller.clientHeight;
  }

  function select(index, { notify = true } = {}) {
    const it = data[index];
    if (!it) return;
    selected = index;
    cardThumb.replaceWith((cardThumb = thumb(it, "lg")));
    cardName.textContent = it.label;
    const extent = it.meters;
    const length =
      extent < 0.01 ? extent * 1000 : extent < 1 ? extent * 100 : extent;
    const unit = extent < 0.01 ? "mm" : extent < 1 ? "cm" : "m";
    cardCat.textContent = Number.isFinite(extent)
      ? it.category + " · " + Number(length.toPrecision(3)) + " " + unit
      : it.category;
    cardCat.title = "Size along the longest dimension";
    scaleValue.textContent = formatWeight(it.kg);
    const readout = document.getElementById("selected-readout");
    if (readout) {
      readout.replaceChildren(
        h("b", null, it.label),
        " " + formatWeight(it.kg),
      );
      readout.title =
        "Selected: " + it.label + ", about " + formatWeight(it.kg);
    }
    for (const [i, row] of rows) row.setAttribute("aria-selected", i === index);
    const p = results.indexOf(it);
    if (p >= 0) cursor = p;
    paint();
    if (notify) onSelect(index);
  }

  function move(p) {
    if (!results.length) return;
    cursor = Math.max(0, Math.min(results.length - 1, p));
    reveal(cursor);
    paint();
  }

  scroller.addEventListener("click", (e) => {
    const row = e.target.closest(".lib-row");
    if (row) select(+row.dataset.index);
  });

  // Arrow keys move the highlight, Enter picks it. Selection does not follow
  // the highlight because each pick may load a model.
  function keys(e) {
    const page = Math.max(1, Math.floor(scroller.clientHeight / ROW) - 1);
    const step = {
      ArrowDown: 1,
      ArrowUp: -1,
      PageDown: page,
      PageUp: -page,
    }[e.key];
    if (step) move(cursor + step);
    else if (e.key === "Home" && e.currentTarget === scroller) move(0);
    else if (e.key === "End" && e.currentTarget === scroller)
      move(results.length - 1);
    else if (e.key === "Enter" && results[cursor])
      select(results[cursor].index);
    else return;
    e.preventDefault();
  }
  scroller.addEventListener("keydown", keys);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) {
      // First Escape clears the search; the next one closes the drawer.
      e.preventDefault();
      e.stopPropagation();
      input.value = "";
      update({ resetScroll: true });
      return;
    }
    keys(e);
  });
  input.addEventListener("input", () => update({ resetScroll: true }));
  clearBtn.addEventListener("click", () => {
    input.value = "";
    update({ resetScroll: true });
    input.focus();
  });

  update();
  select(Math.max(0, Math.min(data.length - 1, initial)));
  reveal(cursor);
  paint();

  return {
    select,
    get selected() {
      return selected;
    },
  };
}
