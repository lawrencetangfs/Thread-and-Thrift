(() => {
  "use strict";

  // ---------- constants ----------
  const SVGNS = "http://www.w3.org/2000/svg";
  // English / Bahasa Melayu (i18n.js). Without it, the page stays in English.
  const I18N = window.LedgerI18n || {
    t: (k, v) => (v ? k.replace(/\{(\w+)\}/g, (m, x) => (x in v ? String(v[x]) : m)) : k),
    tv: (x) => x,
    months: () => ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  };
  const t = I18N.t, tv = I18N.tv;
  const MONTHS_OF = () => I18N.months();
  const CO2_PER_KG = 3.2;        // kg CO2e avoided per kg textile diverted & reused (conservative; see tooltip)
  // Monthly targets: weight and attendance from the Project Plan; items at its ratio of 30 per 25 kg.
  const TARGETS_FIRST = { kg: 20, items: 24, people: 12 };
  const TARGETS_LATER = { kg: 15, items: 18, people: 8 };
  const TABS = ["dashboard", "log-donation", "log-item", "log-session", "feedback", "donors", "stakeholders"];
  const COLLECTIONS = ["donations", "items", "stakeholders", "sessions", "feedback"];
  const DESTINATIONS = ["Returned to donor", "Family in need", "Local shop", "Sold", "Still with us"];
  const ACTIVITY_PREVIEW = 12;
  const ACTIVITY_MAX = 200;
  const LOAD_TIMEOUT_MS = 10000;
  const DEMO_TICK_MS = 2600;
  const OFFLINE_KEY = "thread-and-thrift-ledger";
  const QUERIES = [            // [collection, order field, direction, limit]
    ["donations", "date", "desc", 1000],
    ["items", "date", "desc", 1000],
    ["stakeholders", "createdAt", "asc", 200],
    ["sessions", "date", "desc", 200],
    ["feedback", "date", "desc", 1000],
  ];
  const LOAD_ERROR = {
    donations: "Couldn't load drop-offs right now. Reload the page to try again.",
    items: "Couldn't load finished items right now. Reload the page to try again.",
    stakeholders: "Couldn't load stakeholders right now. Reload the page to try again.",
    sessions: "Couldn't load sessions right now. Reload the page to try again.",
    feedback: "Couldn't load feedback right now. Reload the page to try again.",
  };

  const state = {
    donations: [],
    items: [],
    stakeholders: [],
    sessions: [],
    feedback: [],
    loaded:    {},
    confirmed: {},           // a non-cached snapshot has arrived
    slow:      {},
    failed:    {},
    db: null,                // the database the page is showing: live, offline or demo
    mode: null,              // "live" | "local" | "demo"
    base: null,              // { db, mode } to return to when a demo ends
    dbResolved: false,
    readOnly: false,         // view-only access to the live database
    downloads: null,
    gen: 0,                  // bumps on every switch, so late snapshots from the old database are ignored
    unsubs: [],
    timers: [],
    showAllActivity: false,
  };

  // ---------- DOM helpers (store data is only ever set as text) ----------
  const $ = (id) => document.getElementById(id);
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null) continue;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else node.setAttribute(k, v);
      }
    }
    (children || []).forEach((c) => c && node.appendChild(c));
    return node;
  }
  function svgEl(tag, attrs, text) {
    const node = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, String(v));
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function emptyNote(text, isError) { return el("p", { class: isError ? "empty err" : "empty", text }); }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Re-render without losing keyboard focus on a button that gets rebuilt.
  function keepFocus(fn) {
    const active = document.activeElement;
    const key = active && active.dataset ? active.dataset.key : null;
    fn();
    if (key) {
      const again = document.querySelector('[data-key="' + (window.CSS && CSS.escape ? CSS.escape(key) : key) + '"]');
      if (again && again !== active) again.focus();
    }
  }

  // ---------- numbers & dates ----------
  const nf = new Map();
  function fmt(v, dp) {
    const key = dp || 0;
    if (!nf.has(key)) nf.set(key, new Intl.NumberFormat("en-MY", { minimumFractionDigits: key, maximumFractionDigits: key }));
    return nf.get(key).format(Number(v) || 0);
  }
  const pad = (n) => String(n).padStart(2, "0");
  function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayISO() { return isoOf(new Date()); }
  function parseISO(s) {
    // Local-time parse of YYYY-MM-DD (never via Date's UTC parsing of date-only strings).
    const m = typeof s === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(s) : null;
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d.getTime()) ? null : d;
  }
  function isValidISO(s) { return parseISO(s) !== null; }
  function monthKey(s) { return typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])/.test(s) ? s.slice(0, 7) : null; }
  function currentMonthKey() { return todayISO().slice(0, 7); }
  function nextMonth(key) {
    let y = +key.slice(0, 4), m = +key.slice(5, 7) + 1;
    if (m > 12) { m = 1; y += 1; }
    return y + "-" + pad(m);
  }
  function monthLabel(key) { return MONTHS_OF()[+key.slice(5, 7) - 1] + " " + key.slice(2, 4); }
  function weekStartISO(s) {
    const d = parseISO(s);
    if (!d) return null;
    const day = d.getDay();                 // 0 = Sunday
    d.setDate(d.getDate() + (day === 0 ? -6 : 1 - day));   // back to Monday
    return isoOf(d);
  }
  function addDaysISO(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return isoOf(d); }
  function shortDate(s) {
    const d = parseISO(s);
    if (!d) return "—";
    const base = d.getDate() + " " + MONTHS_OF()[d.getMonth()];
    return d.getFullYear() === new Date().getFullYear() ? base : base + " " + String(d.getFullYear()).slice(2);
  }

  const kgOf = (d) => Number(d.kg) || 0;
  const qtyOf = (i) => Number(i.quantity) || 0;
  const norm = (s) => (typeof s === "string" ? s.trim() : "");

  // ---------- toast ----------
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast show" + (kind === "err" ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = "toast"; }, 3800);
  }

  // ---------- tabs (with #hash so a section can be bookmarked) ----------
  function showTab(name, focusTab) {
    if (!TABS.includes(name)) name = "dashboard";
    document.querySelectorAll(".tab").forEach((btn) => {
      const on = btn.dataset.tab === name;
      btn.setAttribute("aria-selected", String(on));
      btn.tabIndex = on ? 0 : -1;
      if (on && focusTab) btn.focus();
      if (on) revealTab(btn);
    });
    document.querySelectorAll("[data-view]").forEach((v) => { v.hidden = v.id !== name; });
    if (name === "dashboard") charts.forEach((_, wrap) => drawChart(wrap));
  }
  // Scroll the tab strip sideways only (scrollIntoView could also scroll the page's parent frame).
  function revealTab(btn) {
    const nav = btn.parentElement;
    const b = btn.getBoundingClientRect(), n = nav.getBoundingClientRect();
    if (b.left < n.left) nav.scrollLeft -= n.left - b.left + 12;
    else if (b.right > n.right) nav.scrollLeft += b.right - n.right + 12;
  }
  function goTab(name, focusTab) {
    showTab(name, focusTab);
    try {
      if (location.hash.slice(1) !== name) history.replaceState(null, "", "#" + name);
    } catch (e) { /* sandboxed frames may refuse; the tab still switches */ }
  }
  function initTabs() {
    const tabs = Array.from(document.querySelectorAll(".tab"));
    tabs.forEach((btn, idx) => {
      btn.addEventListener("click", () => goTab(btn.dataset.tab));
      btn.addEventListener("keydown", (ev) => {
        let next = null;
        if (ev.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
        else if (ev.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
        else if (ev.key === "Home") next = tabs[0];
        else if (ev.key === "End") next = tabs[tabs.length - 1];
        if (next) { ev.preventDefault(); goTab(next.dataset.tab, true); }
      });
    });
    showTab(location.hash.slice(1));
    window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
  }

  // ---------- info tooltips (hover, keyboard focus, or tap) ----------
  function initTips() {
    const infos = Array.from(document.querySelectorAll(".info"));
    const closeAll = (except) => infos.forEach((b) => { if (b !== except) b.setAttribute("aria-expanded", "false"); });
    infos.forEach((b) => {
      b.setAttribute("aria-expanded", "false");
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const open = b.getAttribute("aria-expanded") !== "true";
        closeAll(b);
        b.setAttribute("aria-expanded", String(open));
      });
    });
    document.addEventListener("click", () => closeAll());
    document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeAll(); });
  }

  // ---------- sync status pill ----------
  function updateSync() {
    const pill = $("sync"), text = $("sync-text");
    let s, label;
    if (!state.dbResolved) { s = "connecting"; label = "Connecting…"; }
    else if (!state.db) { s = "offline"; label = "Saving isn't available here"; }
    else if (state.mode === "demo") { s = "demo"; label = "Demo · sample data, nothing is saved"; }
    else if (COLLECTIONS.some((c) => state.failed[c])) { s = "error"; label = "Some data couldn't load"; }
    else if (COLLECTIONS.some((c) => state.slow[c])) { s = "slow"; label = "Still connecting; figures may be out of date"; }
    else if (COLLECTIONS.some((c) => !state.loaded[c])) { s = "connecting"; label = "Loading…"; }
    else if (state.mode === "local") {
      s = "local";
      label = state.db.persistent ? "Offline · saved on this device only" : "Offline · lost when this page closes";
    }
    else if (state.readOnly) { s = "live"; label = "Live · view only"; }
    else { s = "live"; label = "Live · saved for everyone"; }
    pill.dataset.state = s;
    text.textContent = t(label);
  }

  // ---------- CSV export ----------
  function csvCell(v) {
    if (v === null || v === undefined) return "";
    let s = String(v);
    // Stop spreadsheet apps treating typed text as a formula.
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(headers, rows) {
    return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }
  function byDateAsc(a, b) { return (a.date || "").localeCompare(b.date || "") || (a.createdAt || 0) - (b.createdAt || 0); }
  function donationsCSV() {
    const rows = [];
    state.donations.slice().sort(byDateAsc).forEach((d) => {
      const fabrics = Array.isArray(d.fabrics) && d.fabrics.length ? d.fabrics : [{ type: "", kg: d.kg }];
      fabrics.forEach((f) => rows.push([d.date || "", d.block || "", d.donor || "", f.type || "", f.kg ?? "", d.notes || ""]));
    });
    return toCSV(["date", "block", "donor", "fabric_type", "kg", "notes"], rows);
  }
  function itemsCSV() {
    const rows = state.items.slice().sort(byDateAsc).map((i) => [
      i.date || "", i.itemType || "", i.quantity ?? "", i.destination || "", i.madeBy || "", i.saleAmount ?? "", i.handedOn || "",
    ]);
    return toCSV(["date", "item_type", "quantity", "destination", "made_by", "sale_amount_rm", "handed_over"], rows);
  }
  function salesCSV() {
    const rows = state.items.filter(isSale).sort(byDateAsc).map((i) => [
      saleDate(i), i.itemType || "", i.quantity ?? "", i.saleAmount, i.madeBy || "",
    ]);
    return toCSV(["date", "item_type", "quantity", "sale_amount_rm", "made_by"], rows);
  }
  const isSale = (i) => i.destination === "Sold" && Number(i.saleAmount) > 0;
  const saleDate = (i) => i.handedOn || i.date || "";
  function sessionsCSV() {
    const rows = state.sessions.slice().sort(byDateAsc).map((s) => [s.date || "", s.participants ?? "", s.volunteers ?? "", s.usedKg ?? "", s.notes || ""]);
    return toCSV(["date", "participants", "volunteers", "fabric_used_kg", "notes"], rows);
  }
  function feedbackCSV() {
    const rows = state.feedback.slice().sort(byDateAsc).map((f) => [f.date || "", f.when || "", f.who || "", f.rating ?? "", f.comment || ""]);
    return toCSV(["date", "when", "who", "rating", "comment"], rows);
  }

  async function doExport(kind) {
    if (["donations", "items", "sessions", "feedback"].some((c) => !state.loaded[c])) {
      toast(t("Records are still loading. Try again in a moment."));
      return;
    }
    const name = (what) => "thread-and-thrift-" + (state.mode === "demo" ? "demo-" : "") + what + "-" + todayISO() + ".csv";
    const jobs = {
      donations: () => ({ data: donationsCSV(), filename: name("dropoffs") }),
      items:     () => ({ data: itemsCSV(),     filename: name("items") }),
      sales:     () => ({ data: salesCSV(),     filename: name("sales") }),
      sessions:  () => ({ data: sessionsCSV(),  filename: name("sessions") }),
      feedback:  () => ({ data: feedbackCSV(),  filename: name("feedback") }),
    };
    if (!jobs[kind]) return;
    const job = jobs[kind]();
    if (state.downloads) {
      try {
        // The BOM lets Excel read names with non-English characters correctly.
        await state.downloads.save({ filename: job.filename, data: "﻿" + job.data });
        toast(t("Saved {file}", { file: job.filename }));
      } catch (e) {
        toast(t("The download didn't go through."), "err");
      }
      return;
    }
    // No downloads in this view: copy the CSV instead (still inside the click).
    try {
      await navigator.clipboard.writeText(job.data);
      toast(t("Downloads aren't available here, so the CSV was copied to your clipboard. Paste it into a spreadsheet."));
    } catch (e) {
      toast(t("Couldn't export from this view."), "err");
    }
  }

  function initExportMenu() {
    const toggle = $("export-toggle");
    const menu = $("export-menu");
    const items = Array.from(menu.querySelectorAll("button"));
    const setOpen = (open, focusToggle) => {
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      if (open) items[0].focus();
      else if (focusToggle) toggle.focus();
    };
    toggle.addEventListener("click", () => setOpen(menu.hidden));
    document.addEventListener("click", (ev) => {
      if (!menu.hidden && !menu.contains(ev.target) && !toggle.contains(ev.target)) setOpen(false);
    });
    menu.addEventListener("keydown", (ev) => {
      const idx = items.indexOf(document.activeElement);
      if (ev.key === "Escape") { ev.preventDefault(); setOpen(false, true); }
      else if (ev.key === "ArrowDown") { ev.preventDefault(); items[(idx + 1) % items.length].focus(); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); items[(idx - 1 + items.length) % items.length].focus(); }
      else if (ev.key === "Tab") setOpen(false);
    });
    items.forEach((b) => b.addEventListener("click", () => {
      setOpen(false, true);
      doExport(b.dataset.export);
    }));
  }

  // ---------- demo mode: every tab runs on a temporary copy filled with sample data ----------
  // Real records are never read or written while it runs; stopping reconnects to them.
  function initDemo() {
    const toggle = $("demo-toggle");
    const banner = $("demo-banner");
    let timer = null;
    labelDemo();

    toggle.addEventListener("click", () => {
      const starting = state.mode !== "demo";
      clearInterval(timer);
      timer = null;
      if (starting) {
        if (!window.LedgerDB || !window.LedgerDemo) { toast(t("Demo mode couldn't start on this page."), "err"); return; }
        const db = window.LedgerDB.memory(window.LedgerDemo.seed(todayISO()));
        const sim = window.LedgerDemo.simulator(db);
        connect(db, "demo");
        goTab("dashboard");
        timer = setInterval(() => {
          if (state.mode === "demo" && state.db === db) Promise.resolve(sim.step(state)).catch(() => {});
        }, DEMO_TICK_MS);
      } else {
        connect(state.base ? state.base.db : null, state.base ? state.base.mode : null);
      }
      banner.hidden = !starting;
      toggle.setAttribute("aria-pressed", String(starting));
      labelDemo();
    });
  }
  function labelDemo() {
    const toggle = $("demo-toggle"), on = state.mode === "demo";
    toggle.lastChild.textContent = " " + t(on ? "Stop demo" : "Demo mode");
    toggle.firstChild.textContent = on ? "■" : "▶";
  }

  // ---------- loading / error gate shared by every list and chart ----------
  function gate(wrap, cols) {
    const failed = cols.find((c) => state.failed[c]);
    if (failed) {
      clear(wrap);
      wrap.appendChild(emptyNote(t(LOAD_ERROR[failed]), true));
      return true;
    }
    if (cols.some((c) => !state.loaded[c])) {
      clear(wrap);
      wrap.appendChild(emptyNote(t(cols.some((c) => state.slow[c]) ? "Still connecting…" : "Loading…")));
      return true;
    }
    return false;
  }

  // ---------- stats ----------
  function renderStats() {
    const ready = state.loaded.donations && state.loaded.items;
    const ids = ["stat-kg", "stat-items", "stat-blocks", "stat-sessions", "stat-co2", "stat-index"];
    if (!ready) {
      ids.forEach((id) => { $(id).textContent = "—"; });
      $("index-fill").style.width = "0";
      $("stat-people-unit").textContent = t("participants + volunteers");
      $("stat-rating-unit").textContent = t("average after a session, out of 5");
      return;
    }
    const kg = state.donations.reduce((s, d) => s + kgOf(d), 0);
    const items = state.items.reduce((s, i) => s + qtyOf(i), 0);
    const blocks = new Set(state.donations.map((d) => norm(d.block).toLowerCase()).filter(Boolean));
    const dates = new Set();
    state.sessions.forEach((s) => s.date && dates.add(s.date));

    $("stat-kg").textContent = fmt(kg, 1);
    $("stat-items").textContent = fmt(items);
    $("stat-blocks").textContent = fmt(blocks.size);
    $("stat-sessions").textContent = fmt(dates.size);
    $("stat-co2").textContent = fmt(kg * CO2_PER_KG, 1);

    // Sustainability index: the real current calendar month only.
    const mk = currentMonthKey();
    const monthDonations = state.donations.filter((d) => monthKey(d.date) === mk);
    const monthKg = monthDonations.reduce((s, d) => s + kgOf(d), 0);
    const monthItems = state.items.filter((i) => monthKey(i.date) === mk).reduce((s, i) => s + qtyOf(i), 0);
    const monthSessions = state.sessions.filter((s) => monthKey(s.date) === mk);
    const best = (k) => Math.max(0, ...monthSessions.map((s) => Number(s[k]) || 0));
    const target = targetsFor(mk);
    const index = Math.round(
      40 * Math.min(1, monthKg / target.kg) +
      30 * Math.min(1, monthItems / target.items) +
      15 * Math.min(1, best("participants") / target.people) +
      15 * Math.min(1, best("volunteers") / target.people)
    );
    $("stat-index").textContent = String(index);
    $("index-fill").style.width = index + "%";

    const collected = state.donations.reduce((s, d) => s + kgOf(d), 0);
    const used = state.sessions.reduce((s, n) => s + (Number(n.usedKg) || 0), 0);
    $("stat-reuse").textContent = state.sessions.length && collected > 0 ? fmt(Math.min(100, (used / collected) * 100)) + "%" : "—";

    const latest = state.sessions.slice().sort(byDateAsc).pop();
    $("stat-people").textContent = latest ? fmt((Number(latest.participants) || 0) + (Number(latest.volunteers) || 0)) : "—";
    $("stat-people-unit").textContent = latest
      ? t("{p} participants, {v} volunteers", { p: fmt(latest.participants), v: fmt(latest.volunteers) })
      : t("participants + volunteers");

    const after = ratingsFor("After"), before = ratingsFor("Before");
    $("stat-rating").textContent = after ? fmt(after.mean, 1) : "—";
    $("stat-rating-unit").textContent = before ? t("after a session (before: {n})", { n: fmt(before.mean, 1) }) : t("average after a session, out of 5");
  }

  // ---------- SVG bar chart, drawn at the container's real width ----------
  const charts = new Map();
  const chartObserver = typeof ResizeObserver === "function"
    ? new ResizeObserver((entries) => {
        entries.forEach((e) => {
          const spec = charts.get(e.target);
          if (spec && Math.abs(e.target.clientWidth - spec.drawnAt) > 1) drawChart(e.target);
        });
      })
    : null;

  function niceMax(v) {
    if (!(v > 0)) return 1;
    const e = 10 ** Math.floor(Math.log10(v));
    const f = v / e;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
  }

  function setChart(wrap, spec) {
    charts.set(wrap, Object.assign({ drawnAt: -1 }, spec));
    if (chartObserver && !wrap.dataset.observed) { chartObserver.observe(wrap); wrap.dataset.observed = "1"; }
    drawChart(wrap);
  }
  function unsetChart(wrap) { charts.delete(wrap); }

  function drawChart(wrap) {
    const spec = charts.get(wrap);
    if (!spec) return;
    const avail = wrap.clientWidth;
    if (!avail) return;            // hidden tab: the observer redraws once it's visible
    spec.drawnAt = avail;

    const n = spec.labels.length;
    const width = Math.max(avail, n * 42);
    const height = 190;
    const padL = spec.padLeft || 34, padR = 6, padT = 20, padB = 24;
    const plotW = width - padL - padR, plotH = height - padT - padB;
    const max = niceMax(Math.max(0, ...spec.values));
    const slot = plotW / n;
    const barW = Math.max(8, Math.min(42, slot * 0.62));
    const axisFmt = spec.axisFmt || ((v) => String(+v.toFixed(2)));

    const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, width, height, role: "img", "aria-label": spec.ariaLabel });
    [0, 0.5, 1].forEach((f) => {
      const y = Math.round(padT + plotH * (1 - f)) + 0.5;
      svg.appendChild(svgEl("line", { x1: padL, x2: width - padR, y1: y, y2: y, class: f === 0 ? "chart-grid base" : "chart-grid" }));
      svg.appendChild(svgEl("text", { x: padL - 6, y: y + 3.5, "text-anchor": "end", class: "chart-axis" }, axisFmt(max * f)));
    });
    spec.values.forEach((v, i) => {
      const h = (v / max) * plotH;
      const cx = padL + i * slot + slot / 2;
      const y = padT + plotH - h;
      if (v > 0) {
        const bar = svgEl("rect", {
          x: cx - barW / 2, y, width: barW, height: Math.max(h, 1.5), rx: 3,
          class: spec.highlight === i ? "chart-bar now" : "chart-bar",
        });
        bar.appendChild(svgEl("title", {}, spec.titles[i]));
        svg.appendChild(bar);
        svg.appendChild(svgEl("text", { x: cx, y: y - 5, "text-anchor": "middle", class: "chart-value" }, spec.valueFmt(v)));
      }
      svg.appendChild(svgEl("text", { x: cx, y: height - 7, "text-anchor": "middle", class: "chart-axis" }, spec.labels[i]));
    });
    clear(wrap);
    wrap.appendChild(svg);
  }

  // ---------- dashboard panels ----------
  function renderTrend() {
    const wrap = $("trend-chart"), note = $("trend-note");
    note.textContent = "";
    if (gate(wrap, ["donations"])) { unsetChart(wrap); return; }

    const byMonth = new Map();
    state.donations.forEach((d) => {
      const k = monthKey(d.date);
      if (k) byMonth.set(k, (byMonth.get(k) || 0) + kgOf(d));
    });
    if (byMonth.size === 0) {
      unsetChart(wrap);
      clear(wrap);
      wrap.appendChild(emptyNote(t("No drop-offs logged yet. Log one from the “Log a drop-off” tab and it will show up here.")));
      return;
    }
    // Every month from the first record to now (or the latest record), so gaps show as gaps. Last 12 only.
    const keys = Array.from(byMonth.keys()).sort();
    const cur = currentMonthKey();
    const end = keys[keys.length - 1] > cur ? keys[keys.length - 1] : cur;
    const months = [];
    for (let k = keys[0], guard = 0; k <= end && guard < 600; k = nextMonth(k), guard++) months.push(k);
    const shown = months.slice(-12);
    const values = shown.map((m) => byMonth.get(m) || 0);
    setChart(wrap, {
      labels: shown.map(monthLabel),
      values,
      titles: shown.map((m, i) => t("{month}: {kg} kg", { month: monthLabel(m), kg: fmt(values[i], 1) })),
      valueFmt: (v) => fmt(v, v < 10 ? 1 : 0),
      highlight: shown.indexOf(cur),
      ariaLabel: t("Kilograms of fabric collected by month: {list}", { list: shown.map((m, i) => monthLabel(m) + " " + fmt(values[i], 1)).join(", ") }),
    });
    const thisMonth = byMonth.get(cur) || 0;
    note.append(t("This month: "), el("strong", { text: fmt(thisMonth, 1) + " kg" }), t(" of the {n} kg target", { n: targetsFor(cur).kg }));
  }

  function renderBars(wrap, rows, emptyText) {
    clear(wrap);
    if (!rows.length) { wrap.appendChild(emptyNote(emptyText)); return; }
    const max = Math.max(1, ...rows.map((r) => r.count));
    rows.forEach((r) => {
      const fill = el("div", { class: "bar-fill" });
      fill.style.width = (r.count > 0 ? Math.max(3, (r.count / max) * 100) : 0) + "%";
      wrap.appendChild(el("div", { class: "bar-row" }, [
        el("span", { class: "bar-label", text: r.label, title: r.label }),
        el("div", { class: "bar-track", "aria-hidden": "true" }, [fill]),
        el("span", { class: "bar-count", text: fmt(r.count) }),
      ]));
    });
  }

  function renderBreakdown() {
    const wrap = $("items-breakdown");
    if (gate(wrap, ["items"])) return;
    const byType = new Map();
    state.items.forEach((i) => {
      const t = norm(i.itemType) || "Other";
      byType.set(t, (byType.get(t) || 0) + qtyOf(i));
    });
    const rows = Array.from(byType, ([label, count]) => ({ label: tv(label), count })).sort((a, b) => b.count - a.count);
    renderBars(wrap, rows, t("No finished items logged yet. They'll show up here once a session's done."));
  }

  function renderDestinations() {
    const wrap = $("dest-breakdown");
    if (gate(wrap, ["items"])) return;
    const byDest = new Map();
    state.items.forEach((i) => {
      const d = norm(i.destination) || "Unrecorded";
      byDest.set(d, (byDest.get(d) || 0) + qtyOf(i));
    });
    const order = (k) => { const i = DESTINATIONS.indexOf(k); return i < 0 ? 99 : i; };
    const rows = Array.from(byDest, ([label, count]) => ({ label, count })).sort((a, b) => order(a.label) - order(b.label))
      .map((r) => ({ label: tv(r.label), count: r.count }));
    renderBars(wrap, rows, t("Once items are logged, this shows how many went back to donors, to families, to shops or were sold."));
  }

  function renderSales() {
    const wrap = $("sales-chart"), note = $("sales-note");
    note.textContent = "";
    if (gate(wrap, ["items"])) { unsetChart(wrap); return; }
    const sold = state.items.filter(isSale);
    if (sold.length === 0) {
      unsetChart(wrap);
      clear(wrap);
      wrap.appendChild(emptyNote(t("No sales logged yet. Mark an item's destination as “Sold” with an amount to see weekly sales here.")));
      return;
    }
    const byWeek = new Map();
    sold.forEach((i) => {
      const wk = weekStartISO(saleDate(i));
      if (wk) byWeek.set(wk, (byWeek.get(wk) || 0) + Number(i.saleAmount));
    });
    const keys = Array.from(byWeek.keys()).sort();
    if (!keys.length) { unsetChart(wrap); clear(wrap); wrap.appendChild(emptyNote(t("Sales are logged but none have a valid date."))); return; }
    const thisWeek = weekStartISO(todayISO());
    const end = keys[keys.length - 1] > thisWeek ? keys[keys.length - 1] : thisWeek;
    const weeks = [];
    for (let w = keys[0], guard = 0; w <= end && guard < 1000; w = addDaysISO(w, 7), guard++) weeks.push(w);
    const shown = weeks.slice(-8);
    const values = shown.map((w) => byWeek.get(w) || 0);
    const label = (w) => { const d = parseISO(w); return d.getDate() + " " + MONTHS_OF()[d.getMonth()]; };
    setChart(wrap, {
      labels: shown.map(label),
      values,
      titles: shown.map((w, i) => t("Week of {date}: RM {amount}", { date: label(w), amount: fmt(values[i], 2) })),
      valueFmt: (v) => fmt(v),
      axisFmt: (v) => "RM" + fmt(v),
      padLeft: 46,
      highlight: shown.indexOf(thisWeek),
      ariaLabel: t("Sales in ringgit by week: {list}", { list: shown.map((w, i) => label(w) + " RM " + fmt(values[i])).join(", ") }),
    });
    const total = sold.reduce((s, i) => s + Number(i.saleAmount), 0);
    const pieces = sold.reduce((s, i) => s + qtyOf(i), 0);
    note.append(t("All time: "), el("strong", { text: "RM " + fmt(total, 2) }), t(pieces === 1 ? " from {n} item sold" : " from {n} items sold", { n: fmt(pieces) }));
  }

  // Two-click delete shared by the activity log and stakeholder directory.
  // The armed state lives here (not in the button) so a re-render keeps it.
  const armed = { key: null, timer: null };
  function deleteButton(key, label, armedLabel, ariaLabel, onConfirm) {
    const isArmed = armed.key === key;
    const btn = el("button", {
      type: "button",
      class: isArmed ? "btn-del armed" : "btn-del",
      "data-key": key,
      "aria-label": isArmed ? t("Confirm: {what}", { what: ariaLabel }) : ariaLabel,
      text: isArmed ? t(armedLabel) : t(label),
    });
    btn.addEventListener("click", async () => {
      clearTimeout(armed.timer);
      if (armed.key !== key) {
        armed.key = key;
        armed.timer = setTimeout(() => { armed.key = null; refreshLists(); }, 4000);
        refreshLists();
        return;
      }
      armed.key = null;
      btn.disabled = true;
      btn.textContent = "…";
      try {
        await withRetry(onConfirm);
        toast(t("Removed."));
      } catch (e) {
        toast(t(writeError(e, "remove")), "err");
        refreshLists();
      }
    });
    return btn;
  }
  function refreshLists() {
    keepFocus(() => { renderActivity(); renderStakeholders(); renderSessions(); renderFeedback(); renderDropoffList(); renderItemList(); });
  }

  function renderActivity() {
    const wrap = $("activity-log"), more = $("activity-more");
    more.hidden = true;
    if (gate(wrap, ["donations", "items"])) return;

    const entries = [];
    if (state.loaded.donations) state.donations.forEach((d) => {
      const bits = [];
      if (kgOf(d)) bits.push(fmt(kgOf(d), 1) + " kg");
      const types = Array.isArray(d.fabrics) ? d.fabrics.map((f) => f && f.type).filter(Boolean) : [];
      if (types.length) bits.push(types.map(tv).join(", "));
      if (norm(d.block)) bits.push(norm(d.block));
      if (norm(d.donor)) bits.push(t("from {name}", { name: norm(d.donor) }));
      entries.push({ col: "donations", id: d.id, date: d.date || "", createdAt: d.createdAt || 0, kind: "donation",
        kindLabel: t("Drop-off"), text: bits.length ? bits.join(" · ") : t("Fabric logged"), what: "Remove this drop-off ({text})" });
    });
    if (state.loaded.items) state.items.forEach((i) => {
      const bits = [(qtyOf(i) || 1) + "× " + (tv(norm(i.itemType)) || t("item"))];
      if (i.destination) bits.push("→ " + tv(i.destination));
      if (isSale(i)) bits.push("RM " + fmt(i.saleAmount, Number.isInteger(Number(i.saleAmount)) ? 0 : 2));
      if (norm(i.madeBy)) bits.push(t("by {name}", { name: norm(i.madeBy) }));
      entries.push({ col: "items", id: i.id, date: i.date || "", createdAt: i.createdAt || 0, kind: "item",
        kindLabel: t("Made"), text: bits.join(" · "), what: "Remove this item entry ({text})" });
    });
    entries.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);

    clear(wrap);
    if (!entries.length) {
      wrap.appendChild(emptyNote(t("Nothing logged yet. Activity appears here as soon as the first drop-off or item is logged.")));
      return;
    }
    const limit = state.showAllActivity ? ACTIVITY_MAX : ACTIVITY_PREVIEW;
    entries.slice(0, limit).forEach((e) => {
      const canDelete = canWrite() && e.id;
      wrap.appendChild(el("div", { class: "activity-row" }, [
        el("span", { class: "activity-date", text: shortDate(e.date), title: e.date || null }),
        el("span", { class: "kind " + e.kind, text: e.kindLabel }),
        el("span", { class: "activity-text", text: e.text }),
        canDelete
          ? deleteButton(e.col + ":" + e.id, "×", "Remove?", t(e.what, { text: e.text }),
              () => state.db.collection(e.col).doc(e.id).delete())
          : el("span"),
      ]));
    });
    if (entries.length > ACTIVITY_PREVIEW) {
      more.hidden = false;
      more.textContent = state.showAllActivity
        ? t("Show fewer")
        : t("Show all {n} entries", { n: fmt(Math.min(entries.length, ACTIVITY_MAX)) });
    }
  }

  function renderDashboard() {
    renderStats();
    renderTrend();
    renderBreakdown();
    renderSales();
    renderDestinations();
    keepFocus(renderActivity);
  }

  // ---------- sessions & feedback ----------
  function meanSd(values) {
    if (!values.length) return null;
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
    return { mean, sd, n: values.length };
  }
  const ratingsFor = (when) => meanSd(state.feedback.filter((f) => f.when === when).map((f) => Number(f.rating)).filter((r) => r >= 1 && r <= 5));

  // The first month with a logged session has the higher launch targets.
  function targetsFor(mk) {
    const first = state.sessions.map((s) => monthKey(s.date)).filter(Boolean).sort()[0];
    return !first || mk <= first ? TARGETS_FIRST : TARGETS_LATER;
  }

  function listEntry(col, id, title, meta, notes, what) {
    return el("div", { class: "entry" }, [
      el("div", { class: "entry-main" }, [
        el("span", { class: "entry-name", text: title }),
        el("span", { class: "entry-meta", text: meta }),
      ]),
      canWrite() && id
        ? deleteButton(col + ":" + id, "Remove", "Confirm remove", what,
            () => state.db.collection(col).doc(id).delete())
        : null,
      notes ? el("p", { class: "entry-notes", text: notes }) : null,
    ]);
  }

  function renderSessions() {
    const wrap = $("session-list");
    if (gate(wrap, ["sessions"])) return;
    clear(wrap);
    if (!state.sessions.length) { wrap.appendChild(emptyNote(t("No sessions logged yet."))); return; }
    state.sessions.forEach((s) => {
      wrap.appendChild(listEntry("sessions", s.id, shortDate(s.date),
        t("{p} participants · {v} volunteers · {kg} kg used", { p: fmt(s.participants), v: fmt(s.volunteers), kg: fmt(s.usedKg, 1) }),
        norm(s.notes), t("Remove session on {date}", { date: shortDate(s.date) })));
    });
  }

  function renderFeedback() {
    const wrap = $("feedback-list"), summary = $("feedback-summary");
    summary.textContent = "";
    if (gate(wrap, ["feedback"])) return;
    clear(wrap);
    if (!state.feedback.length) { wrap.appendChild(emptyNote(t("No feedback recorded yet."))); return; }
    summary.textContent = ["Before", "After"].map((when) => {
      const r = ratingsFor(when);
      return r ? t("{when}: {mean} average, SD {sd} ({n})", { when: tv(when), mean: fmt(r.mean, 1), sd: fmt(r.sd, 2), n: r.n })
        : t("{when}: none yet", { when: tv(when) });
    }).join(" · ");
    state.feedback.forEach((f) => {
      wrap.appendChild(listEntry("feedback", f.id, fmt(f.rating) + " / 5",
        tv(f.when || "") + " · " + tv(f.who || "") + " · " + shortDate(f.date), norm(f.comment), t("Remove this response")));
    });
  }

  // ---------- recent drop-offs and items, beside their forms ----------
  const RECENT_MAX = 15;
  const newestFirst = (a, b) => byDateAsc(b, a);

  function renderDropoffList() {
    const wrap = $("donation-list"), summary = $("donation-summary");
    summary.textContent = "";
    if (gate(wrap, ["donations"])) return;
    clear(wrap);
    if (!state.donations.length) {
      wrap.appendChild(emptyNote(t("No drop-offs logged yet. Each one appears here as soon as it's saved.")));
      return;
    }
    const mk = currentMonthKey();
    const month = state.donations.filter((d) => monthKey(d.date) === mk);
    summary.textContent = t(month.length === 1
      ? "This month: {kg} kg from {n} drop-off, against a {target} kg target"
      : "This month: {kg} kg from {n} drop-offs, against a {target} kg target",
      { kg: fmt(month.reduce((s, d) => s + kgOf(d), 0), 1), n: fmt(month.length), target: targetsFor(mk).kg });
    state.donations.slice().sort(newestFirst).slice(0, RECENT_MAX).forEach((d) => {
      const types = Array.isArray(d.fabrics) ? d.fabrics.map((f) => f && f.type).filter(Boolean).map(tv).join(", ") : "";
      const meta = [shortDate(d.date), types, norm(d.block), norm(d.donor) ? t("from {name}", { name: norm(d.donor) }) : ""].filter(Boolean).join(" · ");
      wrap.appendChild(listEntry("donations", d.id, fmt(kgOf(d), 1) + " kg", meta, norm(d.notes), t("Remove drop-off of {kg} kg", { kg: fmt(kgOf(d), 1) })));
    });
  }

  function renderItemList() {
    const wrap = $("item-list"), summary = $("item-summary");
    summary.textContent = "";
    if (gate(wrap, ["items"])) return;
    clear(wrap);
    if (!state.items.length) {
      wrap.appendChild(emptyNote(t("No items logged yet. Each one appears here as soon as it's saved.")));
      return;
    }
    const mk = currentMonthKey();
    const made = state.items.filter((i) => monthKey(i.date) === mk).reduce((s, i) => s + qtyOf(i), 0);
    const stock = state.items.filter((i) => i.destination === "Still with us").reduce((s, i) => s + qtyOf(i), 0);
    summary.textContent = t("Made this month: {made} of {target} · in stock: {stock}", { made: fmt(made), target: targetsFor(mk).items, stock: fmt(stock) });
    state.items.slice().sort(newestFirst).slice(0, RECENT_MAX).forEach((i) => {
      const meta = [
        shortDate(i.date),
        i.destination ? "→ " + tv(i.destination) + (i.handedOn ? " " + shortDate(i.handedOn) : "") : "",
        isSale(i) ? "RM " + fmt(i.saleAmount, Number.isInteger(Number(i.saleAmount)) ? 0 : 2) : "",
        norm(i.madeBy) ? t("by {name}", { name: norm(i.madeBy) }) : "",
      ].filter(Boolean).join(" · ");
      const title = (qtyOf(i) || 1) + "× " + (tv(norm(i.itemType)) || t("item"));
      wrap.appendChild(listEntry("items", i.id, title, meta, "", t("Remove item entry {title}", { title })));
    });
  }

  // ---------- stock hand-over ----------
  const inStock = () => state.items.filter((i) => i.destination === "Still with us" && qtyOf(i) > 0 && i.id);
  function renderStock() {
    const select = $("h-item");
    const chosen = select.value;
    clear(select);
    const stock = inStock().sort(byDateAsc);
    const placeholder = !state.loaded.items ? "Loading…" : stock.length ? "Choose one…" : "Nothing in stock";
    select.appendChild(el("option", { value: "", text: t(placeholder) }));
    stock.forEach((i) => select.appendChild(el("option", {
      value: i.id,
      text: t("{qty}× {type}, made {date}", { qty: qtyOf(i), type: tv(norm(i.itemType)) || t("item"), date: shortDate(i.date) }) +
        (norm(i.madeBy) ? t(" by {name}", { name: norm(i.madeBy) }) : ""),
    })));
    select.value = stock.some((i) => i.id === chosen) ? chosen : "";
  }

  // A full hand-over rewrites one record. A partial one adds a record for what left, then shrinks the original.
  async function handOver(item, qty, changes) {
    const items = state.db.collection("items");
    const original = Object.assign({}, item);
    delete original.id;
    if (qty >= qtyOf(item)) {
      const ref = items.doc(item.id);
      await withRetry(() => ref.set(Object.assign({}, original, changes)));
      return;
    }
    const moved = items.doc();
    await withRetry(() => moved.set(Object.assign({}, original, changes, { quantity: qty, createdAt: Date.now() })));
    try {
      const rest = Object.assign({}, original, { quantity: qtyOf(item) - qty });
      await withRetry(() => items.doc(item.id).set(rest));
    } catch (e) {
      await moved.delete().catch(() => {}); // don't count the same pieces twice
      throw e;
    }
  }

  // ---------- donors tab ----------
  function renderDonors() {
    const wrap = $("donor-list"), summary = $("donor-summary");
    summary.textContent = "";
    if (gate(wrap, ["donations"])) return;
    if (!state.donations.length) {
      clear(wrap);
      wrap.appendChild(emptyNote(t("No drop-offs logged yet. Donors appear here automatically.")));
      return;
    }
    const byDonor = new Map();
    // Newest first, so the first block seen for a donor is their latest one.
    state.donations.slice().sort((a, b) => byDateAsc(b, a)).forEach((d) => {
      const name = norm(d.donor);
      const key = name.toLowerCase() || "\u0000unspecified";
      if (!byDonor.has(key)) byDonor.set(key, { name: name || t("Unspecified donor"), unnamed: !name, block: "", kg: 0, visits: 0, lastDate: "" });
      const r = byDonor.get(key);
      if (name && r.name === r.name.toLowerCase() && name !== name.toLowerCase()) r.name = name; // prefer "Mrs. Lim" over "mrs. lim"
      r.kg += kgOf(d);
      r.visits += 1;
      if (!r.block && norm(d.block)) r.block = norm(d.block);
      if ((d.date || "") > r.lastDate) r.lastDate = d.date || "";
    });
    let rows = Array.from(byDonor.values()).sort((a, b) => (a.unnamed - b.unnamed) || (b.kg - a.kg));
    const named = rows.filter((r) => !r.unnamed).length;
    const q = norm($("donor-search").value).toLowerCase();
    if (q) rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.block.toLowerCase().includes(q));

    summary.textContent = q
      ? t(rows.length === 1 ? "{n} match" : "{n} matches", { n: fmt(rows.length) })
      : t(named === 1 ? "{n} named donor" : "{n} named donors", { n: fmt(named) });

    clear(wrap);
    if (!rows.length) { wrap.appendChild(emptyNote(t("No donors match “{q}”.", { q }))); return; }
    rows.forEach((r) => {
      wrap.appendChild(el("div", { class: "entry" }, [
        el("div", { class: "entry-main" }, [
          el("span", { class: "entry-name", text: r.name }),
          el("span", { class: "entry-meta", text: r.block || t("Block not recorded") }),
        ]),
        el("div", { class: "entry-stats" }, [
          el("span", {}, [el("strong", { text: fmt(r.kg, 1) }), document.createTextNode(" kg")]),
          el("span", {}, [el("strong", { text: fmt(r.visits) }), document.createTextNode(t(r.visits === 1 ? " visit" : " visits"))]),
          r.lastDate ? el("span", { text: t("last {date}", { date: shortDate(r.lastDate) }) }) : null,
        ]),
      ]));
    });
  }

  // ---------- stakeholders tab ----------
  function renderStakeholders() {
    const wrap = $("stakeholder-list");
    if (gate(wrap, ["stakeholders"])) return;
    clear(wrap);
    if (!state.stakeholders.length) {
      wrap.appendChild(emptyNote(t("No stakeholders added yet. Use the form to add the first one.")));
      return;
    }
    state.stakeholders.forEach((s) => {
      const name = norm(s.name) || t("Unnamed");
      const main = el("div", { class: "entry-main" }, [
        el("span", { class: "entry-name", text: name }),
        el("span", { class: "role-tag", text: tv(norm(s.role) || "Other") }),
        norm(s.contact) ? el("span", { class: "entry-meta", text: norm(s.contact) }) : null,
      ]);
      const row = el("div", { class: "entry" }, [
        main,
        canWrite() && s.id
          ? deleteButton("stakeholders:" + s.id, "Remove", "Confirm remove", t("Remove {name}", { name }),
              () => state.db.collection("stakeholders").doc(s.id).delete())
          : null,
        norm(s.notes) ? el("p", { class: "entry-notes", text: norm(s.notes) }) : null,
      ]);
      wrap.appendChild(row);
    });
  }

  // Suggestions for free-text fields, so the same block or name is typed the same way each time.
  function renderSuggestions() {
    const fill = (id, values) => {
      const list = $(id);
      clear(list);
      const seen = new Map();
      values.map(norm).filter(Boolean).forEach((v) => { if (!seen.has(v.toLowerCase())) seen.set(v.toLowerCase(), v); });
      Array.from(seen.values()).sort((a, b) => a.localeCompare(b)).slice(0, 200)
        .forEach((v) => list.appendChild(el("option", { value: v })));
    };
    fill("blocks-list", state.donations.map((d) => d.block));
    fill("donors-list", state.donations.map((d) => d.donor));
    fill("makers-list", state.items.map((i) => i.madeBy));
  }

  function renderFor(col) {
    if (col === "stakeholders") { keepFocus(renderStakeholders); return; }
    renderDashboard();
    if (col === "donations") { renderDonors(); keepFocus(renderDropoffList); }
    if (col === "items") { renderStock(); keepFocus(renderItemList); }
    if (col === "sessions") keepFocus(renderSessions);
    if (col === "feedback") keepFocus(renderFeedback);
    renderSuggestions();
  }
  function renderAll() {
    renderDashboard();
    renderDonors();
    keepFocus(renderStakeholders);
    renderSessions();
    renderFeedback();
    renderStock();
    renderDropoffList();
    renderItemList();
    renderSuggestions();
  }

  // ---------- writes ----------
  const viewOnly = () => state.readOnly && state.mode === "live";
  const canWrite = () => !!state.db && !viewOnly();

  async function withRetry(fn) {
    try {
      return await fn();
    } catch (e) {
      if (e && e.code === "unavailable") {
        await sleep(400 + Math.random() * 800);
        return fn();
      }
      throw e;
    }
  }

  // Returns an English message key; callers pass it through t().
  function writeError(e, verb) {
    const code = e && e.code;
    if (code === "invalid_argument" && state.mode === "live") {
      setReadOnly();
      return verb === "remove"
        ? "You have view-only access to this page, so you can't remove entries. Ask the page owner for Contributor access."
        : "You have view-only access to this page, so you can't save entries. Ask the page owner for Contributor access.";
    }
    if (code === "quota_exceeded" && state.mode === "local") return "This browser's storage is full, so this couldn't be saved. Export the data as CSV, then clear old records.";
    if (code === "quota_exceeded") return "The ledger's storage is full, so this couldn't be saved. Export the data, then ask the page owner to clear old records.";
    if (code === "resource_exhausted") return "Too many changes at once. Wait a few seconds and try again.";
    if (code === "revoked" || code === "not_granted" || code === "capability_disabled" || code === "capability_removed") {
      return "This page lost its connection to the ledger. Reload the page to reconnect.";
    }
    return verb === "remove" ? "Couldn't remove just now. Check your connection and try again." : "Couldn't save just now. Check your connection and try again.";
  }

  const FORMS = ["donation", "item", "stakeholder", "session", "feedback", "handover"];
  function setFormsEnabled(enabled, message) {
    FORMS.forEach((f) => {
      $(f + "-form").querySelector("button[type=submit]").disabled = !enabled;
      if (message) setStatus($(f + "-status"), message, "err");
    });
  }
  function setReadOnly() {
    if (state.readOnly) return;
    state.readOnly = true;
    if (state.mode === "live") setFormsEnabled(false, "You have view-only access to this page, so new entries can't be saved here.");
    updateSync();
    refreshLists();
  }

  // A message is an English key, { key, vars } (vars may be a function, re-read on each draw), or a list of them.
  function msgText(m) {
    if (Array.isArray(m)) return m.map(msgText).filter(Boolean).join(" ");
    if (m && typeof m === "object") return t(m.key, typeof m.vars === "function" ? m.vars() : m.vars);
    return m ? t(m) : "";
  }
  const statusTimers = new WeakMap();
  const statusMsgs = new Map();
  function setStatus(node, msg, kind, autoClear) {
    clearTimeout(statusTimers.get(node));
    statusMsgs.set(node, msg);
    node.textContent = msgText(msg);
    node.className = "form-status" + (kind ? " " + kind : "");
    if (autoClear) statusTimers.set(node, setTimeout(() => { statusMsgs.delete(node); node.textContent = ""; node.className = "form-status"; }, 5000));
  }
  function redrawStatuses() { statusMsgs.forEach((m, node) => { node.textContent = msgText(m); }); }

  // Marks fields invalid, focuses the first one, and reports the message. Returns true when there were problems.
  function reportInvalid(statusNode, problems) {
    if (!problems.length) return false;
    problems.forEach((p) => p.field && p.field.setAttribute("aria-invalid", "true"));
    const first = problems.find((p) => p.field);
    if (first) first.field.focus();
    setStatus(statusNode, problems.map((p) => p.msg).filter(Boolean), "err");
    return true;
  }
  function clearInvalid(form) { form.querySelectorAll('[aria-invalid="true"]').forEach((n) => n.removeAttribute("aria-invalid")); }

  // Guards a submit; returns false (with a message) when saving isn't possible right now.
  function readyToSave(statusNode) {
    if (!state.dbResolved) { setStatus(statusNode, "Still connecting to the ledger. Try again in a moment.", "err"); return false; }
    if (!state.db) { setStatus(statusNode, "Saving isn't available here.", "err"); return false; }
    if (viewOnly()) { setStatus(statusNode, "You have view-only access, so entries can't be saved.", "err"); return false; }
    return true;
  }

  async function save(form, statusNode, col, payload, okText, onDone) {
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    setStatus(statusNode, "Saving…");
    const ref = state.db.collection(col).doc(); // one id, so a retry can't create a duplicate
    try {
      await withRetry(() => ref.set(payload));
      setStatus(statusNode, okText, "ok", true);
      onDone();
    } catch (e) {
      setStatus(statusNode, writeError(e, "save"), "err");
    } finally {
      if (canWrite()) btn.disabled = false;
    }
  }

  // ---------- fabric rows (drop-off form) ----------
  function addFabricRow(focus) {
    const node = $("fabric-row-template").content.firstElementChild.cloneNode(true);
    node.querySelector(".btn-remove-row").addEventListener("click", () => {
      const rows = document.querySelectorAll("#fabric-rows .fabric-row");
      if (rows.length > 1) {
        node.remove();
        $("add-fabric-row").focus();
      } else {
        node.querySelector(".fabric-type").value = "";
        node.querySelector(".fabric-kg").value = "";
        node.querySelector(".fabric-type").focus();
      }
      updateFabricTotal();
    });
    $("fabric-rows").appendChild(node);
    if (focus) node.querySelector(".fabric-type").focus();
  }
  function readFabricRows() {
    const fabrics = [], problems = [];
    document.querySelectorAll("#fabric-rows .fabric-row").forEach((row) => {
      const typeEl = row.querySelector(".fabric-type"), kgEl = row.querySelector(".fabric-kg");
      const type = typeEl.value, raw = kgEl.value.trim(), kg = parseFloat(raw);
      if (!type && !raw) return;                                // a blank row is simply ignored
      if (!type) problems.push({ field: typeEl, msg: "Pick a fabric type for each weight." });
      if (!(kg > 0) || kg > 1000) problems.push({ field: kgEl, msg: "Enter a weight between 0.1 and 1000 kg for each fabric type." });
      if (type && kg > 0 && kg <= 1000) fabrics.push({ type, kg: Math.round(kg * 100) / 100 });
    });
    return { fabrics, problems };
  }
  function updateFabricTotal() {
    let total = 0;
    document.querySelectorAll("#fabric-rows .fabric-kg").forEach((i) => { const v = parseFloat(i.value); if (v > 0) total += v; });
    const out = $("fabric-total");
    clear(out);
    if (total > 0) out.append(t("Total "), el("strong", { text: fmt(total, 1) + " kg" }));
  }

  // ---------- forms ----------
  function initForms() {
    $("d-date").value = todayISO();
    $("i-date").value = todayISO();
    $("d-date").max = $("i-date").max = todayISO();
    ["n-date", "f-date", "h-date"].forEach((id) => { $(id).value = todayISO(); $(id).max = todayISO(); });
    addFabricRow(false);
    $("add-fabric-row").addEventListener("click", () => addFabricRow(true));
    $("fabric-rows").addEventListener("input", updateFabricTotal);

    // Clear an error mark as soon as the field is edited.
    FORMS.forEach((f) => $(f + "-form").addEventListener("input", (ev) => {
      if (ev.target.getAttribute && ev.target.getAttribute("aria-invalid") === "true") ev.target.removeAttribute("aria-invalid");
    }));

    const destSelect = $("i-dest"), amountField = $("i-amount-field");
    destSelect.addEventListener("change", () => {
      amountField.hidden = destSelect.value !== "Sold";
      if (amountField.hidden) $("i-amount").value = "";
    });

    // Drop-off
    const dForm = $("donation-form"), dStatus = $("donation-status");
    dForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      clearInvalid(dForm);
      if (!readyToSave(dStatus)) return;
      const date = $("d-date").value;
      const { fabrics, problems } = readFabricRows();
      if (!fabrics.length && !problems.length) {
        problems.push({ field: document.querySelector("#fabric-rows .fabric-type"), msg: "Add at least one fabric type with its weight." });
      }
      if (!isValidISO(date)) problems.unshift({ field: $("d-date"), msg: "Enter the date of the drop-off." });
      if (reportInvalid(dStatus, dedupe(problems))) return;
      const payload = {
        date,
        block: norm($("d-block").value),
        donor: norm($("d-donor").value),
        notes: norm($("d-notes").value),
        fabrics,
        kg: Math.round(fabrics.reduce((s, f) => s + f.kg, 0) * 100) / 100,
        createdAt: Date.now(),
      };
      save(dForm, dStatus, "donations", payload, { key: "Logged {kg} kg. Thank you!", vars: { kg: fmt(payload.kg, 1) } }, () => {
        dForm.reset();
        $("d-date").value = date;              // stewards often log several drop-offs from the same day
        clear($("fabric-rows"));
        addFabricRow(false);
        updateFabricTotal();
      });
    });

    // Finished item
    const iForm = $("item-form"), iStatus = $("item-status");
    iForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      clearInvalid(iForm);
      if (!readyToSave(iStatus)) return;
      const date = $("i-date").value;
      const itemType = $("i-type").value;
      const qtyRaw = $("i-qty").value.trim();
      const qty = Number(qtyRaw);
      const destination = destSelect.value;
      const amount = parseFloat($("i-amount").value);
      const problems = [];
      if (!isValidISO(date)) problems.push({ field: $("i-date"), msg: "Enter the date." });
      if (!itemType) problems.push({ field: $("i-type"), msg: "Choose the item type." });
      if (!qtyRaw || !Number.isInteger(qty) || qty < 1 || qty > 10000) problems.push({ field: $("i-qty"), msg: "Quantity must be a whole number of 1 or more." });
      if (!destination) problems.push({ field: destSelect, msg: "Choose where it went." });
      if (destination === "Sold" && !(amount > 0)) problems.push({ field: $("i-amount"), msg: "Enter the sale amount." });
      if (reportInvalid(iStatus, problems)) return;
      const payload = { date, itemType, quantity: qty, destination, madeBy: norm($("i-maker").value), createdAt: Date.now() };
      if (destination === "Sold") payload.saleAmount = Math.round(amount * 100) / 100;
      save(iForm, iStatus, "items", payload, { key: "Logged {qty}× {type}. Nice work!", vars: () => ({ qty, type: tv(itemType).toLowerCase() }) }, () => {
        iForm.reset();
        $("i-date").value = date;
        amountField.hidden = true;
      });
    });

    // Stakeholder
    const sForm = $("stakeholder-form"), sStatus = $("stakeholder-status");
    sForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      clearInvalid(sForm);
      if (!readyToSave(sStatus)) return;
      const name = norm($("s-name").value), role = $("s-role").value;
      const problems = [];
      if (!name) problems.push({ field: $("s-name"), msg: "Enter a name." });
      if (!role) problems.push({ field: $("s-role"), msg: "Pick a role." });
      if (reportInvalid(sStatus, problems)) return;
      const payload = { name, role, contact: norm($("s-contact").value), notes: norm($("s-notes").value), createdAt: Date.now() };
      save(sForm, sStatus, "stakeholders", payload, { key: "Added {name}.", vars: { name } }, () => sForm.reset());
    });

    // Session
    const nForm = $("session-form"), nStatus = $("session-status");
    nForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      clearInvalid(nForm);
      if (!readyToSave(nStatus)) return;
      const date = $("n-date").value;
      const problems = [];
      if (!isValidISO(date)) problems.push({ field: $("n-date"), msg: "Enter the date." });
      const read = (id, msg, whole, max) => {
        const raw = $(id).value.trim(), v = Number(raw);
        if (!raw || !(v >= 0) || v > max || (whole && !Number.isInteger(v))) problems.push({ field: $(id), msg });
        return v;
      };
      const participants = read("n-participants", "Enter the number of participants (0 or more).", true, 1000);
      const volunteers = read("n-volunteers", "Enter the number of volunteers (0 or more).", true, 1000);
      const usedKg = read("n-used", "Enter the kg of fabric used (0 or more).", false, 10000);
      if (reportInvalid(nStatus, problems)) return;
      const payload = { date, participants, volunteers, usedKg: Math.round(usedKg * 100) / 100, notes: norm($("n-notes").value), createdAt: Date.now() };
      save(nForm, nStatus, "sessions", payload, "Session logged.", () => { nForm.reset(); $("n-date").value = date; });
    });

    // Feedback
    const fForm = $("feedback-form"), fStatus = $("feedback-status");
    fForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      clearInvalid(fForm);
      if (!readyToSave(fStatus)) return;
      const date = $("f-date").value, when = $("f-when").value, who = $("f-who").value, rating = Number($("f-rating").value);
      const problems = [];
      if (!isValidISO(date)) problems.push({ field: $("f-date"), msg: "Enter the date." });
      if (!when) problems.push({ field: $("f-when"), msg: "Choose before or after." });
      if (!who) problems.push({ field: $("f-who"), msg: "Choose who answered." });
      if (!rating) problems.push({ field: $("f-rating"), msg: "Choose a rating." });
      if (reportInvalid(fStatus, problems)) return;
      const payload = { date, when, who, rating, comment: norm($("f-comment").value), createdAt: Date.now() };
      save(fForm, fStatus, "feedback", payload, "Saved. Thank you!", () => {
        fForm.reset();
        $("f-date").value = date;
        $("f-when").value = when;            // several people are usually asked in one go
      });
    });

    // Hand-over
    const hForm = $("handover-form"), hStatus = $("handover-status"), hDest = $("h-dest"), hAmountField = $("h-amount-field");
    hDest.addEventListener("change", () => {
      hAmountField.hidden = hDest.value !== "Sold";
      if (hAmountField.hidden) $("h-amount").value = "";
    });
    hForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      clearInvalid(hForm);
      if (!readyToSave(hStatus)) return;
      const item = inStock().find((i) => i.id === $("h-item").value);
      const date = $("h-date").value, qty = Number($("h-qty").value), destination = hDest.value;
      const amount = parseFloat($("h-amount").value);
      const problems = [];
      if (!item) problems.push({ field: $("h-item"), msg: "Choose an item in stock." });
      if (!isValidISO(date) || (item && date < item.date)) problems.push({ field: $("h-date"), msg: "Enter a date on or after the day it was made." });
      if (!Number.isInteger(qty) || qty < 1 || (item && qty > qtyOf(item))) problems.push({ field: $("h-qty"), msg: "Enter a whole number, no more than you have in stock." });
      if (!destination) problems.push({ field: hDest, msg: "Choose where it went." });
      if (destination === "Sold" && !(amount > 0)) problems.push({ field: $("h-amount"), msg: "Enter the sale amount." });
      if (reportInvalid(hStatus, problems)) return;
      const changes = { destination, handedOn: date };
      if (destination === "Sold") changes.saleAmount = Math.round(amount * 100) / 100;
      const btn = hForm.querySelector("button[type=submit]");
      btn.disabled = true;
      setStatus(hStatus, "Saving…");
      try {
        await handOver(item, qty, changes);
        setStatus(hStatus, "Recorded.", "ok", true);
        hForm.reset();
        $("h-date").value = date;
        hAmountField.hidden = true;
      } catch (e) {
        setStatus(hStatus, writeError(e, "save"), "err");
      } finally {
        if (canWrite()) btn.disabled = false;
      }
    });

    $("donor-search").addEventListener("input", renderDonors);
    $("activity-more").addEventListener("click", () => {
      state.showAllActivity = !state.showAllActivity;
      renderActivity();
    });
  }
  function dedupe(problems) {
    const seen = new Set();
    return problems.map((p) => (seen.has(p.msg) ? { field: p.field, msg: "" } : (seen.add(p.msg), p)))
      .filter((p) => p.field || p.msg);
  }

  // ---------- live data ----------
  function subscribe(col, query) {
    const gen = state.gen;
    const current = () => gen === state.gen;
    const timer = setTimeout(() => {
      if (current() && !state.confirmed[col]) { state.slow[col] = true; renderFor(col); updateSync(); }
    }, LOAD_TIMEOUT_MS);
    state.timers.push(timer);
    const unsub = query.onSnapshot(
      (snap) => {
        if (!current()) return;
        state[col] = snap.docs.map((d) => Object.assign({}, d.data(), { id: d.id }));
        state.loaded[col] = true;
        if (!(snap.metadata && snap.metadata.fromCache)) {
          clearTimeout(timer);
          state.confirmed[col] = true;
          state.slow[col] = false;
        }
        renderFor(col);
        updateSync();
      },
      () => {
        if (!current()) return;
        clearTimeout(timer);
        state.loaded[col] = true;
        state.slow[col] = false;
        state.failed[col] = true;
        renderFor(col);
        updateSync();
      }
    );
    if (typeof unsub === "function") state.unsubs.push(unsub);
  }

  // Point every tab at one database: the live one, the offline one, or a demo copy.
  function connect(db, mode) {
    state.gen += 1;
    state.unsubs.forEach((u) => { try { u(); } catch (e) { /* already closed */ } });
    state.unsubs = [];
    state.timers.forEach(clearTimeout);
    state.timers = [];
    state.db = db || null;
    state.mode = db ? mode : null;
    state.showAllActivity = false;
    armed.key = null;
    COLLECTIONS.forEach((c) => {
      state[c] = [];
      state.loaded[c] = state.confirmed[c] = state.slow[c] = state.failed[c] = false;
    });
    FORMS.forEach((f) => setStatus($(f + "-status"), ""));

    if (!state.db) {
      if (state.dbResolved) {
        COLLECTIONS.forEach((c) => { state.loaded[c] = true; });
        setFormsEnabled(false, "Saving isn't available here.");
      } else {
        setFormsEnabled(false);
        FORMS.forEach((f) => setStatus($(f + "-status"), "Connecting to the ledger…"));
      }
      updateSync();
      renderAll();
      return;
    }
    if (canWrite()) setFormsEnabled(true);
    else setFormsEnabled(false, "You have view-only access to this page, so new entries can't be saved here.");
    updateSync();
    renderAll();
    try {
      QUERIES.forEach(([col, field, dir, limit]) => subscribe(col, state.db.collection(col).orderBy(field, dir).limit(limit)));
    } catch (e) {
      COLLECTIONS.forEach((c) => { state.loaded[c] = true; state.failed[c] = true; });
      updateSync();
      renderAll();
    }
  }

  async function initDb() {
    const use = window.claude && typeof window.claude.use === "function" ? (name) => window.claude.use(name) : null;
    if (use) {
      // Independent of the db: downloads can resolve later, and export falls back to copying until then.
      Promise.resolve().then(() => use("downloads")).then((d) => { state.downloads = d || null; }).catch(() => {});
    }
    let db = null;
    try { db = use ? await use("db") : null; } catch (e) { db = null; }
    state.dbResolved = true;
    // Without the live database (opened from a file, or hosted elsewhere), keep the ledger in this browser.
    if (db) state.base = { db, mode: "live" };
    else if (window.LedgerDB) state.base = { db: window.LedgerDB.local(OFFLINE_KEY), mode: "local" };
    else state.base = { db: null, mode: null };
    if (state.mode !== "demo") connect(state.base.db, state.base.mode);   // a demo already running keeps going
  }

  // ---------- language switch: redraw everything the script wrote ----------
  function onLangChange() {
    updateSync();
    labelDemo();
    redrawStatuses();
    keepFocus(renderAll);
    updateFabricTotal();
  }

  // ---------- start ----------
  function start() {
    document.addEventListener("langchange", onLangChange);
    initTabs();
    initTips();
    initExportMenu();
    initDemo();
    initForms();
    // Until the database answers, saving waits; say so instead of failing silently.
    setFormsEnabled(false);
    FORMS.forEach((f) => setStatus($(f + "-status"), "Connecting to the ledger…"));
    updateSync();
    renderAll();
    initDb();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
