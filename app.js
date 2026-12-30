(() => {
  "use strict";

  const SVGNS = "http://www.w3.org/2000/svg";
  const MONTH_LABELS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const CO2_PER_KG = 3.2; // kg CO2e avoided per kg textile diverted & reused (conservative estimate; see info tooltip)
  const TARGET_KG_MONTH = 30;
  const TARGET_ITEMS_MONTH = 12;
  const TARGET_DONORS_MONTH = 12;
  const FABRIC_TYPES = ["Cotton","Denim","Polyester / synthetic blend","Linen","Wool","Silk / satin","Mixed or unsorted","Other"];

  const state = {
    donations: [],
    items: [],
    stakeholders: [],
    donationsLoaded: false,
    itemsLoaded: false,
    stakeholdersLoaded: false,
    db: null,
    downloads: null,
    demo: null, // { kg, items, blocks:Set, sessions:Set, activity:[] } while active, else null
  };

  // ---------- small DOM helpers (never innerHTML with store data) ----------
  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else node.setAttribute(k, v);
      }
    }
    (children || []).forEach((c) => node.appendChild(c));
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // ---------- tabs ----------
  function initTabs() {
    const tabs = Array.from(document.querySelectorAll(".tab"));
    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        tabs.forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
        document.querySelectorAll("[data-view]").forEach((v) => {
          v.hidden = v.id !== btn.dataset.tab;
        });
      });
    });
  }

  // ---------- date helpers ----------
  function todayISO() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function monthKey(dateStr) {
    return typeof dateStr === "string" && dateStr.length >= 7 ? dateStr.slice(0, 7) : null;
  }
  function monthLabel(key) {
    const parts = key.split("-");
    const idx = parseInt(parts[1], 10) - 1;
    return (MONTH_LABELS[idx] || "?") + " " + parts[0].slice(2);
  }
  function weekStartISO(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) return null;
    const day = d.getDay(); // 0=Sun..6=Sat
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function weekLabel(dateStr) {
    const d = new Date(dateStr + "T00:00:00");
    return MONTH_LABELS[d.getMonth()] + " " + d.getDate();
  }
  function currentMonthKey() { return monthKey(todayISO()); }

  // ---------- CSV ----------
  function csvEscape(v) {
    const s = v === null || v === undefined ? "" : String(v);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCSV(headers, rows) {
    const lines = [headers.map(csvEscape).join(",")];
    rows.forEach((r) => lines.push(r.map(csvEscape).join(",")));
    return lines.join("\r\n");
  }
  function donationsCSV() {
    const headers = ["date", "block", "donor", "fabric_type", "kg", "notes"];
    const rows = [];
    state.donations.forEach((d) => {
      const fabrics = Array.isArray(d.fabrics) && d.fabrics.length ? d.fabrics : [{ type: "", kg: d.kg }];
      fabrics.forEach((f) => {
        rows.push([d.date || "", d.block || "", d.donor || "", f.type || "", f.kg || "", d.notes || ""]);
      });
    });
    return toCSV(headers, rows);
  }
  function itemsCSV() {
    const headers = ["date", "item_type", "quantity", "destination", "made_by", "sale_amount_rm"];
    const rows = state.items.map((i) => [i.date || "", i.itemType || "", i.quantity || "", i.destination || "", i.madeBy || "", i.saleAmount != null ? i.saleAmount : ""]);
    return toCSV(headers, rows);
  }
  function salesCSV() {
    const headers = ["date", "item_type", "quantity", "sale_amount_rm", "made_by"];
    const rows = state.items
      .filter((i) => i.destination === "Sold" && i.saleAmount)
      .map((i) => [i.date || "", i.itemType || "", i.quantity || "", i.saleAmount, i.madeBy || ""]);
    return toCSV(headers, rows);
  }

  // Plain browser download — used when the Claude "downloads" capability isn't present (e.g. GitHub Pages).
  function browserDownload(filename, data) {
    const blob = new Blob(["\ufeff" + data], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function doExport(kind) {
    const map = {
      donations: { data: donationsCSV(), filename: "thread-and-thrift-dropoffs.csv" },
      items: { data: itemsCSV(), filename: "thread-and-thrift-items.csv" },
      sales: { data: salesCSV(), filename: "thread-and-thrift-sales.csv" },
    };
    const job = map[kind];
    if (!job) return;
    if (!state.downloads) {
      try {
        browserDownload(job.filename, job.data);
      } catch (e) {
        alertInline("Downloads aren't available here.");
      }
      return;
    }
    try {
      await state.downloads.save({ filename: job.filename, data: job.data });
    } catch (e) {
      // declined / unavailable — nothing more to do, viewer already saw why if there was a prompt
    }
  }
  function alertInline(msg) {
    // artifacts can't show alert()/confirm(); surface via the export toggle label briefly instead
    const btn = document.getElementById("export-toggle");
    const original = btn.textContent;
    btn.textContent = msg;
    setTimeout(() => { btn.textContent = original; }, 2500);
  }

  function initExportMenu() {
    const toggle = document.getElementById("export-toggle");
    const menu = document.getElementById("export-menu");
    toggle.addEventListener("click", () => {
      const open = !menu.hidden;
      menu.hidden = open;
      toggle.setAttribute("aria-expanded", String(!open));
    });
    document.addEventListener("click", (ev) => {
      if (!menu.hidden && !menu.contains(ev.target) && ev.target !== toggle) {
        menu.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    menu.querySelectorAll("button[data-export]").forEach((b) => {
      b.addEventListener("click", () => {
        doExport(b.dataset.export);
        menu.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // ---------- demo mode (visual only — never touches the shared database) ----------
  function initDemo() {
    const toggle = document.getElementById("demo-toggle");
    const banner = document.getElementById("demo-banner");
    let timer = null;

    toggle.addEventListener("click", () => {
      if (state.demo) {
        state.demo = null;
        clearInterval(timer);
        banner.hidden = true;
        toggle.textContent = "▶ Demo mode";
        renderAll();
        return;
      }
      state.demo = { kg: 0, items: 0, blocks: new Set(), dates: new Set(), activity: [] };
      banner.hidden = false;
      toggle.textContent = "■ Stop demo";
      renderAll();
      timer = setInterval(() => {
        if (!state.demo) return;
        const roll = Math.random();
        if (roll < 0.5) {
          const kg = Math.round((0.5 + Math.random() * 2.5) * 10) / 10;
          state.demo.kg += kg;
          const block = "Block " + (6 + Math.floor(Math.random() * 3));
          state.demo.blocks.add(block);
          state.demo.dates.add(todayISO());
          state.demo.activity.unshift({ kind: "demo", kindLabel: "Demo", text: kg.toFixed(1) + " kg · " + block + " (simulated)" });
        } else {
          const n = 1 + Math.floor(Math.random() * 3);
          const types = ["Tote bag", "Cleaning rag", "Cushion cover"];
          const type = types[Math.floor(Math.random() * types.length)];
          state.demo.items += n;
          state.demo.activity.unshift({ kind: "demo", kindLabel: "Demo", text: n + "× " + type + " (simulated)" });
        }
        state.demo.activity = state.demo.activity.slice(0, 8);
        renderAll();
      }, 1600);
    });
  }

  // ---------- rendering: stats ----------
  function renderStats() {
    const realKg = state.donations.reduce((sum, d) => sum + (Number(d.kg) || 0), 0);
    const realItems = state.items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    const realBlocks = new Set(state.donations.map((d) => (d.block || "").trim()).filter(Boolean));
    const realDates = new Set();
    state.donations.forEach((d) => d.date && realDates.add(d.date));
    state.items.forEach((i) => i.date && realDates.add(i.date));

    const kg = realKg + (state.demo ? state.demo.kg : 0);
    const items = realItems + (state.demo ? state.demo.items : 0);
    const blocksCount = state.demo ? new Set([...realBlocks, ...state.demo.blocks]).size : realBlocks.size;
    const sessionsCount = state.demo ? new Set([...realDates, ...state.demo.dates]).size : realDates.size;

    document.getElementById("stat-kg").textContent = kg ? kg.toFixed(1) : "0";
    document.getElementById("stat-items").textContent = String(items);
    document.getElementById("stat-blocks").textContent = String(blocksCount);
    document.getElementById("stat-sessions").textContent = String(sessionsCount);
    document.getElementById("stat-co2").textContent = (kg * CO2_PER_KG).toFixed(1);

    // sustainability index — current real calendar month only (demo never counts toward a real score)
    const mKey = currentMonthKey();
    const monthKg = state.donations.filter((d) => monthKey(d.date) === mKey).reduce((s, d) => s + (Number(d.kg) || 0), 0);
    const monthItems = state.items.filter((i) => monthKey(i.date) === mKey).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
    const monthDonors = new Set(
      state.donations.filter((d) => monthKey(d.date) === mKey).map((d) => (d.donor || "").trim().toLowerCase()).filter(Boolean)
    ).size;
    const index = Math.round(
      40 * Math.min(1, monthKg / TARGET_KG_MONTH) +
      30 * Math.min(1, monthItems / TARGET_ITEMS_MONTH) +
      30 * Math.min(1, monthDonors / TARGET_DONORS_MONTH)
    );
    document.getElementById("stat-index").textContent = String(index);
  }

  // ---------- generic to-scale bar chart (SVG) ----------
  function drawBarChart(wrap, labels, values, opts) {
    clear(wrap);
    opts = opts || {};
    const max = Math.max(...values, opts.minMax || 1);
    const width = Math.max(260, labels.length * 70);
    const height = 180;
    const padLeft = opts.padLeft || 34, padBottom = 28, padTop = 10, padRight = 10;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const barW = Math.min(44, plotW / labels.length - 14);

    const svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", opts.ariaLabel || "Bar chart");

    [0, 0.5, 1].forEach((frac) => {
      const y = padTop + plotH * (1 - frac);
      const line = document.createElementNS(SVGNS, "line");
      line.setAttribute("x1", String(padLeft));
      line.setAttribute("x2", String(width - padRight));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("class", "chart-grid");
      svg.appendChild(line);

      const label = document.createElementNS(SVGNS, "text");
      label.setAttribute("x", String(padLeft - 6));
      label.setAttribute("y", String(y + 4));
      label.setAttribute("text-anchor", "end");
      label.setAttribute("font-size", "9");
      label.setAttribute("class", "chart-axis-label");
      label.textContent = opts.yFormat ? opts.yFormat(max * frac) : (max * frac).toFixed(frac === 0 ? 0 : 1);
      svg.appendChild(label);
    });

    labels.forEach((lab, i) => {
      const v = values[i];
      const barH = (v / max) * plotH;
      const x = padLeft + i * (plotW / labels.length) + ((plotW / labels.length) - barW) / 2;
      const y = padTop + plotH - barH;

      const rect = document.createElementNS(SVGNS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", String(Math.max(barW, 4)));
      rect.setAttribute("height", String(Math.max(barH, 1)));
      rect.setAttribute("rx", "3");
      rect.setAttribute("class", "chart-bar");
      svg.appendChild(rect);

      const vLabel = document.createElementNS(SVGNS, "text");
      vLabel.setAttribute("x", String(x + barW / 2));
      vLabel.setAttribute("y", String(y - 4));
      vLabel.setAttribute("text-anchor", "middle");
      vLabel.setAttribute("font-size", "10");
      vLabel.setAttribute("font-weight", "700");
      vLabel.setAttribute("class", "chart-value-label");
      vLabel.textContent = opts.vFormat ? opts.vFormat(v) : v.toFixed(1);
      svg.appendChild(vLabel);

      const mLabel = document.createElementNS(SVGNS, "text");
      mLabel.setAttribute("x", String(x + barW / 2));
      mLabel.setAttribute("y", String(height - padBottom + 16));
      mLabel.setAttribute("text-anchor", "middle");
      mLabel.setAttribute("font-size", "10");
      mLabel.setAttribute("class", "chart-month-label");
      mLabel.textContent = lab;
      svg.appendChild(mLabel);
    });

    wrap.appendChild(svg);
  }

  function renderTrend() {
    const wrap = document.getElementById("trend-chart");
    if (!state.donationsLoaded) { clear(wrap); return; }
    if (state.donations.length === 0 && !state.demo) {
      clear(wrap);
      wrap.appendChild(el("p", { class: "chart-empty", text: "No drop-offs logged yet. Log one from the “Log a Drop-off” tab and it'll show up here." }));
      return;
    }
    const byMonth = new Map();
    state.donations.forEach((d) => {
      const key = monthKey(d.date);
      if (!key) return;
      byMonth.set(key, (byMonth.get(key) || 0) + (Number(d.kg) || 0));
    });
    if (state.demo && state.demo.kg) {
      const key = currentMonthKey();
      byMonth.set(key, (byMonth.get(key) || 0) + state.demo.kg);
    }
    if (byMonth.size === 0) {
      clear(wrap);
      wrap.appendChild(el("p", { class: "chart-empty", text: "No drop-offs logged yet." }));
      return;
    }
    const months = Array.from(byMonth.keys()).sort();
    const values = months.map((m) => byMonth.get(m));
    drawBarChart(wrap, months.map(monthLabel), values, { ariaLabel: "Kilograms of fabric collected by month" });
  }

  function renderBreakdown() {
    const wrap = document.getElementById("items-breakdown");
    if (!state.itemsLoaded) { clear(wrap); return; }
    const byType = new Map();
    state.items.forEach((i) => {
      const t = i.itemType || "Other";
      byType.set(t, (byType.get(t) || 0) + (Number(i.quantity) || 0));
    });
    if (state.demo && state.demo.items) {
      byType.set("Demo items", (byType.get("Demo items") || 0) + state.demo.items);
    }
    clear(wrap);
    if (byType.size === 0) {
      wrap.appendChild(el("p", { class: "breakdown-empty", text: "No finished items logged yet. They'll show up here once a session's done." }));
      return;
    }
    const rows = Array.from(byType.entries()).sort((a, b) => b[1] - a[1]);
    const max = Math.max(...rows.map((r) => r[1]), 1);
    rows.forEach(([type, count]) => {
      const fill = el("div", { class: "breakdown-fill" });
      fill.style.width = Math.max(6, (count / max) * 100) + "%";
      const row = el("div", { class: "breakdown-row" }, [
        el("span", { class: "breakdown-label", text: type }),
        el("div", { class: "breakdown-track" }, [fill]),
        el("span", { class: "breakdown-count", text: String(count) }),
      ]);
      wrap.appendChild(row);
    });
  }

  function renderSales() {
    const wrap = document.getElementById("sales-chart");
    if (!state.itemsLoaded) { clear(wrap); return; }
    const sold = state.items.filter((i) => i.destination === "Sold" && Number(i.saleAmount) > 0);
    clear(wrap);
    if (sold.length === 0) {
      wrap.appendChild(el("p", { class: "chart-empty", text: "No sales logged yet. Mark an item's destination as “Sold” with an amount to see weekly sales here." }));
      return;
    }
    const byWeek = new Map();
    sold.forEach((i) => {
      const wk = weekStartISO(i.date);
      if (!wk) return;
      byWeek.set(wk, (byWeek.get(wk) || 0) + Number(i.saleAmount));
    });
    const weeks = Array.from(byWeek.keys()).sort().slice(-8);
    const values = weeks.map((w) => byWeek.get(w));
    drawBarChart(wrap, weeks.map(weekLabel), values, {
      ariaLabel: "Sales revenue in Ringgit by week",
      vFormat: (v) => "RM" + v.toFixed(0),
      yFormat: (v) => "RM" + v.toFixed(0),
      padLeft: 42,
    });
  }

  function renderActivity() {
    const wrap = document.getElementById("activity-log");
    if (!state.donationsLoaded || !state.itemsLoaded) { clear(wrap); return; }

    const entries = [];
    state.donations.forEach((d) => {
      const bits = [];
      if (d.kg) bits.push(Number(d.kg).toFixed(1) + " kg");
      const fabricTypes = Array.isArray(d.fabrics) ? d.fabrics.map((f) => f.type).filter(Boolean) : [];
      if (fabricTypes.length) bits.push(fabricTypes.join(", "));
      if (d.block) bits.push(d.block);
      if (d.donor) bits.push("from " + d.donor);
      entries.push({
        date: d.date || "",
        createdAt: d.createdAt || 0,
        kind: "donation",
        kindLabel: "Drop-off",
        text: bits.length ? bits.join(" · ") : "Fabric logged",
      });
    });
    state.items.forEach((i) => {
      const bits = [];
      bits.push((i.quantity || 1) + "× " + (i.itemType || "item"));
      if (i.destination) bits.push("→ " + i.destination);
      if (i.destination === "Sold" && i.saleAmount) bits.push("RM" + Number(i.saleAmount).toFixed(0));
      if (i.madeBy) bits.push("by " + i.madeBy);
      entries.push({
        date: i.date || "",
        createdAt: i.createdAt || 0,
        kind: "item",
        kindLabel: "Made",
        text: bits.join(" · "),
      });
    });

    clear(wrap);

    if (state.demo && state.demo.activity.length) {
      state.demo.activity.forEach((a) => {
        const row = el("div", { class: "activity-row" }, [
          el("span", { class: "activity-date", text: "now" }),
          el("span", { class: `activity-kind ${a.kind}`, text: a.kindLabel }),
          el("span", { class: "activity-text", text: a.text }),
        ]);
        wrap.appendChild(row);
      });
    }

    if (entries.length === 0 && !(state.demo && state.demo.activity.length)) {
      wrap.appendChild(el("p", { class: "activity-empty", text: "Nothing logged yet — activity will appear here as soon as the first drop-off or item is logged." }));
      return;
    }

    entries.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);
    entries.slice(0, 14).forEach((e) => {
      const row = el("div", { class: "activity-row" }, [
        el("span", { class: "activity-date", text: e.date || "—" }),
        el("span", { class: `activity-kind ${e.kind}`, text: e.kindLabel }),
        el("span", { class: "activity-text", text: e.text }),
      ]);
      wrap.appendChild(row);
    });
  }

  // ---------- donors tab ----------
  function renderDonors(filterText) {
    const wrap = document.getElementById("donor-list");
    clear(wrap);
    if (!state.donationsLoaded) return;
    if (state.donations.length === 0) {
      wrap.appendChild(el("p", { class: "list-empty", text: "No drop-offs logged yet — donors will appear here automatically." }));
      return;
    }
    const byDonor = new Map();
    state.donations.forEach((d) => {
      const key = (d.donor || "").trim().toLowerCase() || "—unspecified—";
      const display = (d.donor || "").trim() || "Unspecified donor";
      if (!byDonor.has(key)) byDonor.set(key, { display, block: d.block || "", kg: 0, visits: 0, lastDate: "" });
      const row = byDonor.get(key);
      row.kg += Number(d.kg) || 0;
      row.visits += 1;
      if (d.block) row.block = d.block;
      if ((d.date || "") > row.lastDate) row.lastDate = d.date || "";
    });
    let rows = Array.from(byDonor.values()).sort((a, b) => b.kg - a.kg);
    if (filterText) {
      const q = filterText.trim().toLowerCase();
      rows = rows.filter((r) => r.display.toLowerCase().includes(q) || r.block.toLowerCase().includes(q));
    }
    if (rows.length === 0) {
      wrap.appendChild(el("p", { class: "list-empty", text: "No matches." }));
      return;
    }
    rows.forEach((r) => {
      wrap.appendChild(el("div", { class: "donor-row" }, [
        el("span", { class: "donor-name", text: r.display }),
        el("span", { class: "donor-meta", text: r.block || "Block unspecified" }),
        el("span", { class: "donor-meta", text: r.kg.toFixed(1) + " kg total" }),
        el("span", { class: "donor-meta", text: r.visits + " visit" + (r.visits === 1 ? "" : "s") }),
        el("span", { class: "donor-meta", text: r.lastDate ? "last: " + r.lastDate : "" }),
      ]));
    });
  }

  function initDonorSearch() {
    const input = document.getElementById("donor-search");
    input.addEventListener("input", () => renderDonors(input.value));
  }

  // ---------- stakeholders tab ----------
  function renderStakeholders() {
    const wrap = document.getElementById("stakeholder-list");
    clear(wrap);
    if (!state.stakeholdersLoaded) return;
    if (state.stakeholders.length === 0) {
      wrap.appendChild(el("p", { class: "list-empty", text: "No stakeholders added yet. Use the form above to add the first one." }));
      return;
    }
    state.stakeholders.forEach((s) => {
      const left = el("div", { class: "stakeholder-left" }, [
        el("span", { class: "stakeholder-name", text: s.name || "Unnamed" }),
        el("span", { class: "stakeholder-role", text: s.role || "Other" }),
        el("span", { class: "stakeholder-meta", text: s.contact || "" }),
        el("span", { class: "stakeholder-meta", text: s.notes || "" }),
      ]);
      const delBtn = el("button", { class: "btn-ghost", text: "Remove" });
      let confirming = false;
      let revertTimer = null;
      delBtn.addEventListener("click", async () => {
        if (!confirming) {
          confirming = true;
          delBtn.textContent = "Confirm remove?";
          revertTimer = setTimeout(() => { confirming = false; delBtn.textContent = "Remove"; }, 4000);
          return;
        }
        clearTimeout(revertTimer);
        delBtn.disabled = true;
        delBtn.textContent = "Removing…";
        try {
          await state.db.collection("stakeholders").doc(s.id).delete();
        } catch (e) {
          delBtn.disabled = false;
          delBtn.textContent = "Couldn't remove";
        }
      });
      wrap.appendChild(el("div", { class: "stakeholder-row" }, [left, delBtn]));
    });
  }

  function initStakeholderForm() {
    const form = document.getElementById("stakeholder-form");
    const status = document.getElementById("stakeholder-status");
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!state.db) return;
      const name = document.getElementById("s-name").value.trim();
      const role = document.getElementById("s-role").value;
      if (!name || !role) {
        status.textContent = "Enter a name and pick a role.";
        status.className = "form-status err";
        return;
      }
      const payload = {
        name,
        role,
        contact: document.getElementById("s-contact").value.trim(),
        notes: document.getElementById("s-notes").value.trim(),
        createdAt: Date.now(),
      };
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      status.textContent = "Saving…";
      status.className = "form-status";
      try {
        await state.db.collection("stakeholders").add(payload);
        status.textContent = "Added.";
        status.className = "form-status ok";
        form.reset();
      } catch (e) {
        status.textContent = e && e.code === "invalid_argument"
          ? "This view can't save entries here — ask an editor of this page to add it."
          : "Couldn't save just now. Please try again.";
        status.className = "form-status err";
      } finally {
        btn.disabled = false;
      }
    });
  }

  function renderAll() {
    renderStats();
    renderTrend();
    renderBreakdown();
    renderSales();
    renderActivity();
    renderDonors(document.getElementById("donor-search") ? document.getElementById("donor-search").value : "");
    renderStakeholders();
  }

  // ---------- fabric rows (drop-off form) ----------
  function addFabricRow() {
    const tpl = document.getElementById("fabric-row-template");
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.querySelector(".btn-remove-row").addEventListener("click", () => {
      const rows = document.querySelectorAll("#fabric-rows .fabric-row");
      if (rows.length > 1) node.remove();
    });
    document.getElementById("fabric-rows").appendChild(node);
  }

  function readFabricRows() {
    const rows = Array.from(document.querySelectorAll("#fabric-rows .fabric-row"));
    const fabrics = [];
    rows.forEach((row) => {
      const type = row.querySelector(".fabric-type").value;
      const kg = parseFloat(row.querySelector(".fabric-kg").value);
      if (type && kg > 0) fabrics.push({ type, kg: Math.round(kg * 100) / 100 });
    });
    return fabrics;
  }

  // ---------- local fallback database ----------
  // Used when the Claude shared database isn't available (e.g. the site is hosted on GitHub Pages).
  // Starts from data.json (sample data) and keeps any new entries in this browser's localStorage.
  // It mimics the small slice of the Claude db API this app uses:
  //   collection(name).orderBy(field, dir).limit(n).onSnapshot(cb, errCb)
  //   collection(name).add(payload)      collection(name).doc(id).delete()
  function createLocalDb(seed) {
    const KEY = "thread-and-thrift-ledger-v1";
    const NAMES = ["donations", "items", "stakeholders"];
    const listeners = { donations: [], items: [], stakeholders: [] };

    function seedStore() {
      const s = {};
      NAMES.forEach((n) => {
        const rows = seed && Array.isArray(seed[n]) ? seed[n] : [];
        s[n] = rows.map((data, i) => ({ id: n + "-seed-" + i, data }));
      });
      s.sampleVersion = seed && seed.sampleVersion ? seed.sampleVersion : null;
      return s;
    }
    function load() {
      try {
        const raw = JSON.parse(localStorage.getItem(KEY));
        const wanted = seed && seed.sampleVersion ? seed.sampleVersion : null;
        // A newer data.json (different sampleVersion) replaces what an earlier visit saved in this browser.
        if (raw && typeof raw === "object" && NAMES.every((n) => Array.isArray(raw[n])) && raw.sampleVersion === wanted) return raw;
      } catch (e) { /* storage blocked or corrupted — fall through to the seed */ }
      return null;
    }
    function persist() {
      try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* private mode — stays in memory only */ }
    }

    let store = load() || seedStore();
    const seedCount = NAMES.reduce((sum, n) => sum + (seed && Array.isArray(seed[n]) ? seed[n].length : 0), 0);

    function snapshot(name, order, lim) {
      let rows = store[name].slice();
      if (order) {
        const sign = order.dir === "desc" ? -1 : 1;
        rows.sort((a, b) => {
          const x = a.data[order.field], y = b.data[order.field];
          if (x === y) return 0;
          if (x === undefined) return 1;
          if (y === undefined) return -1;
          return (x < y ? -1 : 1) * sign;
        });
      }
      if (lim) rows = rows.slice(0, lim);
      return { docs: rows.map((r) => ({ id: r.id, data: () => JSON.parse(JSON.stringify(r.data)) })) };
    }
    function emit(name) {
      listeners[name].forEach((l) => l.cb(snapshot(name, l.order, l.lim)));
    }
    function makeQuery(name, order, lim) {
      return {
        orderBy(field, dir) { return makeQuery(name, { field, dir: dir || "asc" }, lim); },
        limit(n) { return makeQuery(name, order, n); },
        onSnapshot(cb) {
          const l = { cb, order, lim };
          listeners[name].push(l);
          setTimeout(() => cb(snapshot(name, order, lim)), 0);
          return () => { listeners[name] = listeners[name].filter((x) => x !== l); };
        },
      };
    }

    return {
      isLocal: true,
      seedCount,
      collection(name) {
        if (NAMES.indexOf(name) === -1) throw new Error("Unknown collection: " + name);
        const q = makeQuery(name, null, null);
        return {
          orderBy: q.orderBy,
          limit: q.limit,
          onSnapshot: q.onSnapshot,
          async add(payload) {
            const id = name + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
            store[name].push({ id, data: JSON.parse(JSON.stringify(payload)) });
            persist();
            emit(name);
            return { id };
          },
          doc(id) {
            return {
              async delete() {
                store[name] = store[name].filter((r) => r.id !== id);
                persist();
                emit(name);
              },
            };
          },
        };
      },
      resetToSample() {
        store = seedStore();
        persist();
        NAMES.forEach(emit);
      },
    };
  }

  function showLocalBanner(db) {
    const banner = document.getElementById("local-banner");
    const text = document.getElementById("local-banner-text");
    const reset = document.getElementById("reset-sample");
    if (!banner) return;
    text.textContent = db.seedCount
      ? "Showing sample data for demonstration. Anything you log here is saved only in this browser."
      : "Running without the shared database. Anything you log here is saved only in this browser.";
    banner.hidden = false;
    let confirming = false;
    let timer = null;
    reset.addEventListener("click", () => {
      if (!confirming) {
        confirming = true;
        reset.textContent = "Click again to confirm";
        timer = setTimeout(() => { confirming = false; reset.textContent = "Reset sample data"; }, 4000);
        return;
      }
      clearTimeout(timer);
      confirming = false;
      reset.textContent = "Reset sample data";
      db.resetToSample();
    });
  }

  // ---------- db wiring ----------
  async function initDb() {
    let db = null, downloads = null;
    try { db = (window.claude && window.claude.use) ? await window.claude.use("db") : null; } catch (e) { db = null; }
    try { downloads = (window.claude && window.claude.use) ? await window.claude.use("downloads") : null; } catch (e) { downloads = null; }
    state.downloads = downloads;

    if (!db) {
      // Not running inside Claude: use data.json + localStorage instead of the shared database.
      let seed = {};
      try {
        const res = await fetch("data.json", { cache: "no-store" });
        if (res.ok) seed = await res.json();
      } catch (e) { seed = {}; } // e.g. opened straight from disk, where fetch is blocked
      db = createLocalDb(seed);
      state.local = true;
      showLocalBanner(db);
    }
    state.db = db;

    const timers = {
      donations: setTimeout(() => { if (!state.donationsLoaded) document.getElementById("trend-chart").textContent = "Still connecting…"; }, 10000),
      items: setTimeout(() => { if (!state.itemsLoaded) document.getElementById("items-breakdown").textContent = "Still connecting…"; }, 10000),
      stakeholders: setTimeout(() => { if (!state.stakeholdersLoaded) document.getElementById("stakeholder-list").textContent = "Still connecting…"; }, 10000),
    };

    db.collection("donations").orderBy("date", "desc").limit(1000).onSnapshot(
      (snap) => { clearTimeout(timers.donations); state.donations = snap.docs.map((d) => d.data()); state.donationsLoaded = true; renderAll(); },
      () => { clearTimeout(timers.donations); state.donationsLoaded = true; renderAll(); }
    );
    db.collection("items").orderBy("date", "desc").limit(1000).onSnapshot(
      (snap) => { clearTimeout(timers.items); state.items = snap.docs.map((d) => d.data()); state.itemsLoaded = true; renderAll(); },
      () => { clearTimeout(timers.items); state.itemsLoaded = true; renderAll(); }
    );
    db.collection("stakeholders").orderBy("createdAt", "asc").limit(200).onSnapshot(
      (snap) => { clearTimeout(timers.stakeholders); state.stakeholders = snap.docs.map((d) => Object.assign({ id: d.id }, d.data())); state.stakeholdersLoaded = true; renderAll(); },
      () => { clearTimeout(timers.stakeholders); state.stakeholdersLoaded = true; renderAll(); }
    );
  }

  function setFormsDisabled(disabled, message) {
    document.querySelectorAll("#donation-form button, #item-form button, #stakeholder-form button").forEach((b) => { b.disabled = disabled; });
    if (message) {
      ["donation-status", "item-status", "stakeholder-status"].forEach((id) => {
        document.getElementById(id).textContent = message;
        document.getElementById(id).className = "form-status err";
      });
    }
  }

  // ---------- forms ----------
  function initForms() {
    document.getElementById("d-date").value = todayISO();
    document.getElementById("i-date").value = todayISO();
    addFabricRow();
    document.getElementById("add-fabric-row").addEventListener("click", addFabricRow);

    const destSelect = document.getElementById("i-dest");
    const amountField = document.getElementById("i-amount-field");
    destSelect.addEventListener("change", () => {
      amountField.hidden = destSelect.value !== "Sold";
      if (amountField.hidden) document.getElementById("i-amount").value = "";
    });

    const donationForm = document.getElementById("donation-form");
    const donationStatus = document.getElementById("donation-status");
    donationForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!state.db) return;
      const fabrics = readFabricRows();
      if (fabrics.length === 0) {
        donationStatus.textContent = "Add at least one fabric type with a weight greater than zero.";
        donationStatus.className = "form-status err";
        return;
      }
      const totalKg = Math.round(fabrics.reduce((s, f) => s + f.kg, 0) * 100) / 100;
      const payload = {
        date: document.getElementById("d-date").value || todayISO(),
        block: document.getElementById("d-block").value.trim(),
        donor: document.getElementById("d-donor").value.trim(),
        notes: document.getElementById("d-notes").value.trim(),
        fabrics,
        kg: totalKg,
        createdAt: Date.now(),
      };
      const btn = donationForm.querySelector("button[type=submit]");
      btn.disabled = true;
      donationStatus.textContent = "Saving…";
      donationStatus.className = "form-status";
      try {
        await state.db.collection("donations").add(payload);
        donationStatus.textContent = "Logged. Thank you!";
        donationStatus.className = "form-status ok";
        donationForm.reset();
        document.getElementById("d-date").value = todayISO();
        clear(document.getElementById("fabric-rows"));
        addFabricRow();
      } catch (e) {
        donationStatus.textContent = e && e.code === "invalid_argument"
          ? "This view can't save entries here — ask an editor of this page to log it."
          : "Couldn't save just now. Please try again.";
        donationStatus.className = "form-status err";
      } finally {
        btn.disabled = false;
      }
    });

    const itemForm = document.getElementById("item-form");
    const itemStatus = document.getElementById("item-status");
    itemForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!state.db) return;
      const qty = parseInt(document.getElementById("i-qty").value, 10);
      const itemType = document.getElementById("i-type").value;
      const destination = document.getElementById("i-dest").value;
      const amount = parseFloat(document.getElementById("i-amount").value);
      if (!itemType || !destination || !qty || qty <= 0) {
        itemStatus.textContent = "Fill in the item type, quantity, and destination.";
        itemStatus.className = "form-status err";
        return;
      }
      if (destination === "Sold" && (!amount || amount <= 0)) {
        itemStatus.textContent = "Enter a sale amount for items marked “Sold.”";
        itemStatus.className = "form-status err";
        return;
      }
      const payload = {
        date: document.getElementById("i-date").value || todayISO(),
        itemType,
        quantity: qty,
        destination,
        madeBy: document.getElementById("i-maker").value.trim(),
        createdAt: Date.now(),
      };
      if (destination === "Sold") payload.saleAmount = Math.round(amount * 100) / 100;
      const btn = itemForm.querySelector("button[type=submit]");
      btn.disabled = true;
      itemStatus.textContent = "Saving…";
      itemStatus.className = "form-status";
      try {
        await state.db.collection("items").add(payload);
        itemStatus.textContent = "Logged. Nice work!";
        itemStatus.className = "form-status ok";
        itemForm.reset();
        document.getElementById("i-date").value = todayISO();
        amountField.hidden = true;
      } catch (e) {
        itemStatus.textContent = e && e.code === "invalid_argument"
          ? "This view can't save entries here — ask an editor of this page to log it."
          : "Couldn't save just now. Please try again.";
        itemStatus.className = "form-status err";
      } finally {
        btn.disabled = false;
      }
    });

    initStakeholderForm();
  }

  function start() {
    initTabs();
    initExportMenu();
    initDemo();
    initForms();
    initDonorSearch();
    initDb();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
