/* Thread & Thrift Ledger: playful motion layer.
   It watches what app.js renders and animates the changes, so app.js needs no hooks.
   Nothing here runs when the viewer prefers reduced motion. */
(() => {
  "use strict";

  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !Element.prototype.animate) return;

  const SPRING = "cubic-bezier(.34,1.56,.64,1)";
  const OUT = "cubic-bezier(.22,1,.36,1)";
  const SVGNS = "http://www.w3.org/2000/svg";
  const $ = (id) => document.getElementById(id);
  const watch = (node, opts, fn) => { if (node) new MutationObserver(fn).observe(node, opts); };
  let introDone = false;

  const pop = (node, delay, from) => node.animate(
    [{ opacity: 0, transform: from || "translateY(16px) scale(.96)" }, { opacity: 1, transform: "none" }],
    { duration: 600, delay, easing: SPRING, fill: "backwards" });

  // ---------- numbers count up to their value ----------
  const fmts = new Map();
  function fmtNum(v, dp) {
    if (!fmts.has(dp)) fmts.set(dp, new Intl.NumberFormat("en-MY", { minimumFractionDigits: dp, maximumFractionDigits: dp }));
    return fmts.get(dp).format(v);
  }
  function parseNum(text) {
    const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(\D*)$/.exec(text.trim());
    if (!m) return null;
    return { pre: m[1], num: parseFloat(m[2].replace(/,/g, "")), dp: (m[2].split(".")[1] || "").length, post: m[3], text };
  }
  function countTo(el, t, from, delay, dur) {
    cancelAnimationFrame(el._raf);
    clearTimeout(el._delay);
    clearTimeout(el._safety);
    // Edit the text node in place: app.js always replaces it, which is how the watcher tells the two apart.
    const write = (s) => { const n = el.firstChild; if (n && n.nodeType === 3) n.data = s; };
    el._shown = from;
    // Frames pause in background tabs; the true number must still land on time.
    el._safety = setTimeout(() => {
      cancelAnimationFrame(el._raf);
      el._shown = t.num;
      write(t.text);
    }, (delay || 0) + (dur || 750) + 200);
    const run = () => {
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.max(0, Math.min(1, (now - t0) / (dur || 750)));   // a frame can be stamped just before t0
        const v = from + (t.num - from) * (1 - Math.pow(1 - p, 3));
        el._shown = v;
        if (p < 1) { write(t.pre + fmtNum(v, t.dp) + t.post); el._raf = requestAnimationFrame(step); }
        else { el._shown = t.num; write(t.text); }
      };
      step(t0);
    };
    if (delay) { write(t.pre + fmtNum(from, t.dp) + t.post); el._delay = setTimeout(run, delay); }
    else run();
  }
  function bump(tile) {
    if (!tile) return;
    tile.classList.remove("bump");
    void tile.offsetWidth;
    tile.classList.add("bump");
  }
  function watchStats() {
    document.querySelectorAll(".stat-value").forEach((el) => {
      const tile = el.closest(".stat-tile");
      if (tile) tile.addEventListener("animationend", (e) => { if (e.target === tile) tile.classList.remove("bump"); });
      const t = parseNum(el.textContent);
      if (t) el._shown = t.num;
      watch(el, { childList: true }, () => {
        const text = el.textContent;
        const next = parseNum(text);
        const stop = () => { cancelAnimationFrame(el._raf); clearTimeout(el._delay); clearTimeout(el._safety); };
        if (!next) { stop(); el._shown = null; return; }
        const from = el._shown == null ? 0 : el._shown;
        if (from === next.num) { stop(); el._shown = next.num; return; }   // also halts a count heading elsewhere
        if (introDone && el._shown != null && next.num > from) bump(tile);
        countTo(el, next, from);
      });
    });
  }

  // ---------- header: a needle sews the hem ----------
  function sewHem() {
    const band = document.querySelector(".band");
    if (!band || band._sewn) return;
    band._sewn = true;
    band.classList.add("sewing");
    const needle = document.createElement("span");
    needle.className = "needle";
    needle.setAttribute("aria-hidden", "true");
    needle.innerHTML =
      '<svg viewBox="0 0 60 18" width="60" height="18">' +
      '<path class="thread" d="M-30 13 C -18 4, -8 17, 2 10 S 14 6, 19 9"/>' +
      '<path class="steel" d="M16 7.3 Q 18 6.5 22 6.9 L 56 8.5 L 60 9 L 56 9.5 L 22 11.1 Q 18 11.5 16 10.7 Z"/>' +
      '<ellipse class="eye" cx="20" cy="9" rx="2.6" ry=".9"/></svg>';
    band.appendChild(needle);
    const svg = needle.firstChild;
    const bob = svg.animate(
      [{ transform: "translateY(-3px) rotate(-7deg)" }, { transform: "translateY(3px) rotate(5deg)" }],
      { duration: 150, iterations: Infinity, direction: "alternate", easing: "ease-in-out" });
    const travel = needle.animate([{ left: "0%" }, { left: "100%" }],
      { duration: 1500, delay: 250, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "both" });
    travel.onfinish = () => {
      bob.cancel();
      needle.animate(
        [{ opacity: 1, transform: "translateX(-100%)" }, { opacity: 0, transform: "translateX(-70%) translateY(-26px) rotate(-35deg)" }],
        { duration: 450, easing: OUT, fill: "forwards" }
      ).onfinish = () => { needle.remove(); band.classList.remove("sewing"); };
    };
  }

  // ---------- stat tiles: the dashed border is stitched on ----------
  let maskId = 0;
  function sew(tile, delay) {
    const w = tile.offsetWidth, h = tile.offsetHeight;
    if (!w || !h) return;
    const rect = (attrs) => {
      const r = document.createElementNS(SVGNS, "rect");
      Object.entries(Object.assign({ x: 1, y: 1, width: w - 2, height: h - 2, rx: 8, ry: 8, fill: "none" }, attrs))
        .forEach(([k, v]) => r.setAttribute(k, v));
      return r;
    };
    const id = "stitch-mask-" + (++maskId);
    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "stitch-svg");
    svg.setAttribute("width", w);
    svg.setAttribute("height", h);
    svg.setAttribute("aria-hidden", "true");
    const mask = document.createElementNS(SVGNS, "mask");
    mask.setAttribute("id", id);
    mask.setAttribute("maskUnits", "userSpaceOnUse");
    const reveal = rect({ stroke: "#fff", "stroke-width": 6 });
    mask.appendChild(reveal);
    svg.append(mask, rect({ class: "stitch-line", mask: "url(#" + id + ")" }));
    tile.classList.add("sewing");
    tile.appendChild(svg);
    const len = reveal.getTotalLength();
    reveal.style.strokeDasharray = len + "px " + len + "px";
    reveal.animate([{ strokeDashoffset: len + "px" }, { strokeDashoffset: "0px" }],
      { duration: 800, delay, easing: "cubic-bezier(.45,0,.25,1)", fill: "both" }
    ).onfinish = () => {
      tile.classList.remove("sewing");
      svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }).onfinish = () => svg.remove();
    };
  }

  // ---------- charts grow from the baseline ----------
  const titleOf = (bar) => { const t = bar.querySelector("title"); return t ? t.textContent : ""; };
  function grow(bar, delay) {
    bar.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }],
      { duration: 700, delay, easing: SPRING, fill: "backwards" });
    const label = bar.nextElementSibling;
    if (label && label.classList.contains("chart-value")) {
      label.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
        { duration: 400, delay: delay + 380, easing: OUT, fill: "backwards" });
    }
  }
  function growAll(scope, base) {
    scope.querySelectorAll(".chart-wrap").forEach((wrap) => {
      wrap.querySelectorAll(".chart-bar").forEach((bar, i) => grow(bar, base + i * 60));
    });
    scope.querySelectorAll(".bars").forEach((box) => {
      box.querySelectorAll(".bar-fill").forEach((fill, i) => {
        fill.animate([{ width: "0%" }, { width: fill.style.width }],
          { duration: 800, delay: base + i * 70, easing: SPRING, fill: "backwards" });
      });
    });
  }
  function watchCharts() {
    document.querySelectorAll(".chart-wrap").forEach((wrap) => {
      const titles = () => new Set(Array.from(wrap.querySelectorAll(".chart-bar"), titleOf));
      wrap._titles = wrap.querySelector(".chart-bar") ? titles() : null;
      // A redraw at a new width changes nothing; only bars whose value is new grow.
      watch(wrap, { childList: true }, () => {
        const bars = Array.from(wrap.querySelectorAll(".chart-bar"));
        if (!bars.length) { wrap._titles = null; return; }
        const prev = wrap._titles;
        let k = 0;
        bars.forEach((bar) => { if (!prev || !prev.has(titleOf(bar))) grow(bar, (k++) * 60); });
        wrap._titles = titles();
      });
    });
    document.querySelectorAll(".bars").forEach((box) => {
      const widths = () => new Map(Array.from(box.querySelectorAll(".bar-row"),
        (row) => [row.querySelector(".bar-label").textContent, row.querySelector(".bar-fill").style.width]));
      box._widths = widths();
      watch(box, { childList: true }, () => {
        const prev = box._widths;
        let k = 0;
        box.querySelectorAll(".bar-row").forEach((row) => {
          const label = row.querySelector(".bar-label").textContent, fill = row.querySelector(".bar-fill");
          const known = prev.has(label), from = known ? prev.get(label) : "0%", to = fill.style.width;
          const delay = known ? 0 : (k++) * 70;
          if (!known) pop(row, delay, "translateX(-10px)");
          if (from !== to) fill.animate([{ width: from }, { width: to }], { duration: 800, delay, easing: SPRING, fill: "backwards" });
        });
        box._widths = widths();
      });
    });
  }

  // ---------- lists: new rows slide in and flash ----------
  const rowKey = (row) => Array.from(row.children)
    .filter((c) => c.tagName !== "BUTTON").map((c) => c.textContent).join("|");
  function watchLists() {
    document.querySelectorAll("#activity-log, .row-list").forEach((box) => {
      const rows = () => Array.from(box.children).filter((r) => r.matches(".activity-row, .entry"));
      let seen = rows().length ? new Set(rows().map(rowKey)) : null;
      watch(box, { childList: true }, () => {
        const now = rows();
        if (!now.length) return;                    // loading or empty note: remember what we'd seen
        const fresh = seen ? now.filter((r) => !seen.has(rowKey(r))) : now;
        const flash = seen && fresh.length <= 3;    // a few new rows were just logged; many means "show all"
        fresh.forEach((row, i) => {
          if (flash) row.classList.add("row-new");
          pop(row, flash ? 0 : Math.min(i, 12) * 40, "translateX(-14px)");
        });
        seen = seen || new Set();
        now.forEach((r) => seen.add(rowKey(r)));
      });
    });
    watch($("fabric-rows"), { childList: true }, (records) => {
      records.forEach((r) => r.addedNodes.forEach((n) => { if (n.nodeType === 1) pop(n, 0, "translateY(-8px) scale(.97)"); }));
    });
  }

  // ---------- saving: a tick and a burst of sewing buttons ----------
  const COLORS = ["var(--gold)", "var(--accent)", "var(--good)", "var(--danger)", "var(--stitch)"];
  function burst(from) {
    const r = from.getBoundingClientRect();
    const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
    for (let i = 0; i < 16; i++) {
      const bit = document.createElement("span");
      bit.className = i % 5 < 3 ? "sew-bit button" : "sew-bit scrap";
      bit.setAttribute("aria-hidden", "true");
      bit.style.setProperty("--c", COLORS[i % COLORS.length]);
      document.body.appendChild(bit);
      const a = (-160 + Math.random() * 140) * Math.PI / 180, d = 60 + Math.random() * 90;
      const px = x0 + Math.cos(a) * d, py = y0 + Math.sin(a) * d;
      const ex = px + Math.cos(a) * 25, ey = py + 70 + Math.random() * 60;
      const spin = (Math.random() < .5 ? -1 : 1) * (180 + Math.random() * 360);
      const at = (x, y, s, deg) => "translate(" + x + "px," + y + "px) translate(-50%,-50%) scale(" + s + ") rotate(" + deg + "deg)";
      bit.animate([
        { transform: at(x0, y0, .3, 0), opacity: 1, easing: "cubic-bezier(.2,.7,.4,1)" },
        { transform: at(px, py, 1, spin / 2), opacity: 1, offset: .45, easing: "cubic-bezier(.5,0,1,1)" },
        { transform: at(ex, ey, .8, spin), opacity: 0 },
      ], { duration: 900 + Math.random() * 400 }).onfinish = () => bit.remove();
    }
  }
  function watchSaves() {
    document.querySelectorAll(".form-status").forEach((status) => {
      let wasOk = false;
      watch(status, { attributes: true, attributeFilter: ["class"] }, () => {
        const ok = status.classList.contains("ok");
        if (ok && !wasOk) {
          const btn = status.closest("form") && status.closest("form").querySelector(".btn-primary");
          if (btn) {
            btn.classList.remove("saved");
            void btn.offsetWidth;
            btn.classList.add("saved");
            clearTimeout(btn._saved);
            btn._saved = setTimeout(() => btn.classList.remove("saved"), 1800);
            burst(btn);
          }
          status.animate([{ opacity: 0, transform: "translateY(-4px) scale(.96)" }, { opacity: 1, transform: "none" }],
            { duration: 380, easing: SPRING });
        }
        wasOk = ok;
      });
    });
  }

  // ---------- tabs: a pill stretches across to the chosen tab ----------
  function initTabPill() {
    const nav = document.querySelector(".tabs");
    if (!nav) return;
    const pill = document.createElement("span");
    pill.className = "tab-pill";
    pill.setAttribute("aria-hidden", "true");
    nav.prepend(pill);
    nav.classList.add("has-pill");
    const box = (b) => ({ left: b.offsetLeft, top: b.offsetTop, width: b.offsetWidth, height: b.offsetHeight });
    const place = (b) => {
      const r = box(b);
      Object.assign(pill.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    };
    const current = () => nav.querySelector('.tab[aria-selected="true"]');
    let last = null;
    const move = () => {
      const b = current();
      if (!b) return;
      if (!last || last === b || !b.offsetWidth) { place(b); last = b; return; }
      const a = box(last), z = box(b);
      last = b;
      const L = Math.min(a.left, z.left), R = Math.max(a.left + a.width, z.left + z.width);
      place(b);
      pill.animate([
        { left: a.left + "px", width: a.width + "px", transform: "none", easing: "cubic-bezier(.4,0,.2,1)" },
        { left: L + "px", width: (R - L) + "px", transform: "scaleY(.84)", offset: .45, easing: SPRING },
        { left: z.left + "px", width: z.width + "px", transform: "none" },
      ], { duration: 560 });
    };
    move();
    watch(nav, { attributes: true, subtree: true, attributeFilter: ["aria-selected"] }, move);
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => { const b = current(); if (b) place(b); });
      nav.querySelectorAll(".tab").forEach((t) => ro.observe(t));
    }
  }

  // ---------- sections ----------
  function intro() {
    introDone = true;
    const dash = $("dashboard");
    const tiles = dash.querySelectorAll(".stat-tile");
    tiles.forEach((tile, i) => {
      const d = 150 + i * 80;
      pop(tile, d, "translateY(18px) scale(.92)");
      sew(tile, d + 120);
      const v = tile.querySelector(".stat-value"), t = v && parseNum(v.textContent);
      if (t) countTo(v, t, 0, d + 150, 900);
    });
    const after = 150 + tiles.length * 80;
    dash.querySelectorAll(".panel").forEach((p, i) => pop(p, after + i * 70));
    growAll(dash, after + 200);
    sewHem();
  }
  function enter(view) {
    view.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 360, easing: OUT });
    view.querySelectorAll(".stat-tile, .panel").forEach((p, i) => pop(p, i * 45));
    if (view.id !== "dashboard") return;
    view.querySelectorAll(".stat-value").forEach((v, i) => {
      const t = parseNum(v.textContent);
      if (t) countTo(v, t, 0, i * 45 + 100, 600);
    });
    growAll(view, 250);
  }
  function watchViews() {
    document.querySelectorAll("[data-view]").forEach((view) => {
      watch(view, { attributes: true, attributeFilter: ["hidden"] }, () => {
        if (view.hidden) return;
        if (view.id === "dashboard" && !introDone) intro();
        else enter(view);
      });
    });
  }

  function init() {
    watchViews();
    watchStats();
    watchCharts();
    watchLists();
    watchSaves();
    initTabPill();
    const dash = $("dashboard");
    if (dash && !dash.hidden) intro();
    else sewHem();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
