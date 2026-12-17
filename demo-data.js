/* Thread & Thrift Ledger: sample data and live activity for demo mode.
   LedgerDemo.seed(today)        five months of believable records, ending today
   LedgerDemo.simulator(db)      .step(state) logs one random event (a drop-off, an item,
                                 a hand-over, feedback, someone arriving at today's session)
   Every name and number here is made up. */
(() => {
  "use strict";

  const DONORS = [
    ["Mrs. Lim", "Block 6"], ["Puan Aminah", "Block 6"], ["Mr. Raj", "Block 7"], ["Auntie Wong", "Block 6"],
    ["Encik Faiz", "Block 8"], ["Ms. Tan", "Block 6"], ["Puan Noraini", "Block 7"], ["Mr. Kumar", "Block 6"],
    ["Kak Ros", "Block 8"], ["Uncle Chong", "Block 6"], ["Mdm. Lee", "Block 7"], ["Cik Farah", "Block 6"],
  ];
  const NEW_DONORS = [
    ["Mr. Wong", "Block 7"], ["Puan Salmah", "Block 6"], ["Ms. Priya", "Block 8"], ["Encik Hakim", "Block 6"],
    ["Auntie Siew", "Block 7"], ["Mrs. Devi", "Block 6"],
  ];
  const FABRICS = ["Cotton", "Cotton", "Denim", "Polyester / synthetic blend", "Linen", "Mixed or unsorted", "Silk / satin"];
  // Free text that residents would type: in Malay when the demo runs in Bahasa Melayu.
  const inMalay = () => !!(window.LedgerI18n && window.LedgerI18n.lang === "ms");
  const MAKERS_EN = ["Pak Karim's sewing group", "Auntie Wong", "Student volunteers", "Mdm. Lee"];
  const MAKERS_MS = ["Kumpulan jahitan Pak Karim", "Auntie Wong", "Sukarelawan pelajar", "Mdm. Lee"];
  const PRICE = { "Tote bag": 12, "Cushion cover": 15, "Table sheet": 18, "Coin pouch": 6, "Cleaning rag": 3, "Patchwork blanket": 45, "Kids' clothing": 10 };
  const TYPES = ["Tote bag", "Tote bag", "Cleaning rag", "Cushion cover", "Table sheet", "Coin pouch", "Patchwork blanket", "Kids' clothing"];
  const STAKEHOLDERS_EN = [
    { name: "Block 6 residents' committee", role: "Community Leader", contact: "WhatsApp group", notes: "Shares session posters in the residents' group" },
    { name: "Management office", role: "Building Management", contact: "Office, ground floor", notes: "Approves use of the ground-floor space" },
    { name: "Corner sundry shop", role: "Shop Partner", contact: "Ground floor, unit 3", notes: "Gives our tote bags to customers instead of plastic bags" },
    { name: "Student volunteer lead", role: "Volunteer Coordinator", contact: "Team chat", notes: "Organises the volunteer rota for each session" },
  ];
  const STAKEHOLDERS_MS = [
    { name: "Jawatankuasa penduduk Blok 6", role: "Community Leader", contact: "Kumpulan WhatsApp", notes: "Berkongsi poster sesi dalam kumpulan penduduk" },
    { name: "Pejabat pengurusan", role: "Building Management", contact: "Pejabat, tingkat bawah", notes: "Meluluskan penggunaan ruang tingkat bawah" },
    { name: "Kedai runcit di sudut", role: "Shop Partner", contact: "Tingkat bawah, unit 3", notes: "Memberi beg jinjing kami kepada pelanggan sebagai ganti beg plastik" },
    { name: "Ketua sukarelawan pelajar", role: "Volunteer Coordinator", contact: "Sembang pasukan", notes: "Menyusun jadual sukarelawan bagi setiap sesi" },
  ];
  const COMMENTS_BEFORE_EN = ["Not sure I can sew, but happy to try", "Curious to see what we make", "", "", "Brought my old curtains"];
  const COMMENTS_BEFORE_MS = ["Tak pasti saya pandai menjahit, tapi gembira untuk mencuba", "Ingin tahu apa yang kami akan hasilkan", "", "", "Saya bawa langsir lama saya"];
  const COMMENTS_AFTER_EN = ["Learnt to use the machine!", "Lovely to meet the neighbours", "My grandson loved the tote bag", "", "", "Can we do this every fortnight?", "The aunties are great teachers"];
  const COMMENTS_AFTER_MS = ["Dah belajar guna mesin jahit!", "Seronok berjumpa jiran-jiran", "Cucu saya suka beg jinjing itu", "", "", "Boleh buat ini setiap dua minggu?", "Mak cik-mak cik semua pandai mengajar"];
  const text = () => inMalay()
    ? { MAKERS: MAKERS_MS, STAKEHOLDERS: STAKEHOLDERS_MS, COMMENTS_BEFORE: COMMENTS_BEFORE_MS, COMMENTS_AFTER: COMMENTS_AFTER_MS,
        washed: "Sudah dibasuh dan dilipat", busiest: "Bulatan jahitan paling ramai setakat ini" }
    : { MAKERS: MAKERS_EN, STAKEHOLDERS: STAKEHOLDERS_EN, COMMENTS_BEFORE: COMMENTS_BEFORE_EN, COMMENTS_AFTER: COMMENTS_AFTER_EN,
        washed: "Washed and folded", busiest: "Busiest circle so far" };

  // A seeded random number generator, so the demo tells the same story every time.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const round = (v, dp) => Math.round(v * 10 ** dp) / 10 ** dp;

  function seed(todayISO) {
    const r = rng(20261217);
    const pick = (list) => list[Math.floor(r() * list.length)];
    const between = (lo, hi) => lo + r() * (hi - lo);
    const int = (lo, hi) => Math.floor(between(lo, hi + 1));
    const [ty, tm, td] = todayISO.split("-").map(Number);
    const today = new Date(ty, tm - 1, td);
    const data = { donations: {}, items: {}, sessions: {}, feedback: {}, stakeholders: {} };
    let n = 0, stamp = Date.now() - 1e9;
    const put = (col, doc) => { data[col]["seed" + (++n)] = Object.assign(doc, { createdAt: (stamp += 60000) }); };

    text().STAKEHOLDERS.forEach((s) => put("stakeholders", Object.assign({}, s)));

    for (let back = 4; back >= 0; back--) {
      const first = new Date(ty, tm - 1 - back, 1);
      const last = back === 0 ? td : new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      const day = (d) => iso(new Date(first.getFullYear(), first.getMonth(), d));
      const sessionDay = Math.min(15, last);
      const sessionDate = day(sessionDay);

      // Drop-offs through the month, growing as word spreads.
      let monthKg = 0;
      const drops = int(4, 6) + (4 - back);
      for (let i = 0; i < drops; i++) {
        const [donor, block] = i < 2 ? DONORS[(i + back * 3) % DONORS.length] : pick(DONORS);
        const fabrics = [{ type: pick(FABRICS), kg: round(between(0.8, 3.2), 1) }];
        if (r() < 0.35) fabrics.push({ type: pick(FABRICS), kg: round(between(0.5, 1.8), 1) });
        const kg = round(fabrics.reduce((s, f) => s + f.kg, 0), 2);
        monthKg += kg;
        put("donations", { date: day(int(1, last)), block, donor, notes: r() < 0.2 ? text().washed : "", fabrics, kg });
      }

      // The month's sewing circle and what it made.
      put("sessions", {
        date: sessionDate, participants: int(8, 13), volunteers: int(7, 12),
        usedKg: round(monthKg * between(0.68, 0.82), 1), notes: back === 0 ? text().busiest : "",
      });
      const makes = int(3, 5);
      for (let i = 0; i < makes; i++) {
        const itemType = pick(TYPES), quantity = itemType === "Cleaning rag" ? int(6, 12) : int(2, 6);
        const dest = back === 0 && i < 3 ? "Still with us" : pick(["Returned to donor", "Family in need", "Local shop", "Local shop", "Sold", "Still with us"]);
        const item = { date: sessionDate, itemType, quantity, destination: dest, madeBy: pick(text().MAKERS) };
        if (dest === "Sold") item.saleAmount = quantity * PRICE[itemType];
        if (back > 0 && dest === "Still with us") { item.destination = "Family in need"; item.handedOn = day(Math.min(last, sessionDay + 7)); }
        put("items", item);
      }

      // Feedback before and after the circle.
      for (let i = 0; i < int(4, 5); i++) {
        put("feedback", { date: sessionDate, when: "Before", who: pick(["Participant", "Participant", "Volunteer", "Family member"]), rating: int(3, 4), comment: pick(text().COMMENTS_BEFORE) });
      }
      for (let i = 0; i < int(5, 7); i++) {
        put("feedback", { date: sessionDate, when: "After", who: pick(["Participant", "Participant", "Volunteer", "Family member", "Community leader"]), rating: r() < 0.7 ? 5 : 4, comment: pick(text().COMMENTS_AFTER) });
      }
    }

    // Weekly sales at the shop table over the last eight weeks.
    for (let w = 7; w >= 0; w--) {
      const d = new Date(today);
      d.setDate(d.getDate() - w * 7 - ((d.getDay() + 1) % 7));   // that week's Saturday, never after today
      if (d > today) continue;
      const itemType = pick(["Tote bag", "Tote bag", "Coin pouch", "Cushion cover"]), quantity = int(1, 4);
      put("items", { date: iso(d), itemType, quantity, destination: "Sold", saleAmount: quantity * PRICE[itemType], madeBy: pick(text().MAKERS) });
    }
    return data;
  }

  function simulator(db) {
    const r = Math.random;
    const pick = (list) => list[Math.floor(r() * list.length)];
    const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    const pad2 = (n) => String(n).padStart(2, "0");
    const todayISO = () => { const d = new Date(); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); };
    const fresh = NEW_DONORS.slice();
    const add = (col, doc) => db.collection(col).doc().set(Object.assign(doc, { createdAt: Date.now() }));

    const events = [
      [34, () => {                                   // a resident drops off fabric
        const [donor, block] = fresh.length && r() < 0.35 ? fresh.shift() : pick(DONORS);
        const fabrics = [{ type: pick(FABRICS), kg: Math.round((0.6 + r() * 2.6) * 10) / 10 }];
        return add("donations", { date: todayISO(), block, donor, notes: "", fabrics, kg: fabrics[0].kg });
      }],
      [24, () => {                                   // something comes off the machine
        const itemType = pick(TYPES), quantity = itemType === "Cleaning rag" ? int(3, 8) : int(1, 3);
        const destination = pick(["Still with us", "Still with us", "Family in need", "Local shop", "Sold", "Returned to donor"]);
        const item = { date: todayISO(), itemType, quantity, destination, madeBy: pick(text().MAKERS) };
        if (destination === "Sold") item.saleAmount = quantity * PRICE[itemType];
        return add("items", item);
      }],
      [12, (state) => {                              // stock goes out
        const stock = state.items.filter((i) => i.destination === "Still with us" && i.id);
        if (stock.length < 3) return null;     // keep some stock for the hand-over form
        const item = pick(stock), destination = pick(["Family in need", "Local shop", "Sold", "Returned to donor"]);
        const next = Object.assign({}, item, { destination, handedOn: todayISO() });
        delete next.id;
        if (destination === "Sold") next.saleAmount = (Number(next.quantity) || 1) * (PRICE[next.itemType] || 10);
        return db.collection("items").doc(item.id).set(next);
      }],
      [18, () => add("feedback", {                   // someone rates the session
        date: todayISO(), when: r() < 0.25 ? "Before" : "After", who: pick(["Participant", "Volunteer", "Family member"]),
        rating: r() < 0.65 ? 5 : r() < 0.8 ? 4 : 3, comment: r() < 0.4 ? pick(text().COMMENTS_AFTER) : "",
      })],
      [12, (state) => {                              // another person joins the latest circle
        const session = state.sessions.filter((s) => s.id && s.date)
          .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0))[0];
        if (!session) return add("sessions", { date: todayISO(), participants: int(8, 12), volunteers: int(7, 10), usedKg: 6, notes: "" });
        const next = Object.assign({}, session);
        delete next.id;
        if (r() < 0.6) next.participants = Math.min(20, (Number(next.participants) || 0) + 1);
        else next.volunteers = Math.min(16, (Number(next.volunteers) || 0) + 1);
        next.usedKg = Math.round(((Number(next.usedKg) || 0) + 0.4 + r()) * 10) / 10;
        return db.collection("sessions").doc(session.id).set(next);
      }],
    ];
    const total = events.reduce((s, e) => s + e[0], 0);

    return {
      async step(state) {
        for (let tries = 0; tries < 4; tries++) {
          let roll = r() * total;
          const ev = events.find((e) => (roll -= e[0]) < 0) || events[0];
          const done = ev[1](state);
          if (done) return done;
        }
        return null;
      },
    };
  }

  window.LedgerDemo = { seed, simulator };
})();
