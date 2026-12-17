/* Thread & Thrift Ledger: English / Bahasa Melayu.
   Every string is keyed by its English text, so English needs no table and
   anything missing from the Malay table simply shows in English.
     LedgerI18n.t(key, vars)    translate, filling {name} placeholders from vars
     LedgerI18n.tv(value)       label for a stored value (item type, fabric, role, ...)
     LedgerI18n.months()        short month names in the current language
     LedgerI18n.lang            "en" | "ms"
     LedgerI18n.set(lang)       switch, remember the choice, fire "langchange" on document
   Static page text is marked in the HTML:
     data-i18n                  the element's text is a key
     data-i18n-html             the element's HTML is a key (our own markup only)
     data-i18n-attr="a,b"       those attributes' values are keys
   Stored records always keep their English values; only the labels change. */
(() => {
  "use strict";

  const STORE_KEY = "thread-and-thrift-lang";

  const MS = {
    // ---------- page frame ----------
    "Thread & Thrift Ledger": "Lejar Thread & Thrift",
    "Desa Mentari · Block 6": "Desa Mentari · Blok 6",
    "Tracking fabric saved from the bin, one drop-off and one stitch at a time.":
      "Menjejak fabrik yang diselamatkan daripada tong sampah, satu sumbangan dan satu jahitan pada satu masa.",
    "Language": "Bahasa",
    "Sections": "Bahagian",
    "Dashboard": "Papan pemuka",
    "Log a drop-off": "Rekod sumbangan",
    "Log a finished item": "Rekod barang siap",
    "Log a session": "Rekod sesi",
    "Feedback": "Maklum balas",
    "Donors & participants": "Penderma & peserta",
    "Stakeholders": "Pihak berkepentingan",
    "Export CSV": "Eksport CSV",
    "Drop-offs": "Sumbangan",
    "Finished items": "Barang siap",
    "Sales": "Jualan",
    "Sessions": "Sesi",
    "Demo mode": "Mod demo",
    "Stop demo": "Henti demo",
    "Demo mode: every tab is showing sample data in a temporary copy, with new activity every few seconds. Try any form; nothing is saved, and your real records come back when you stop the demo.":
      "Mod demo: setiap tab memaparkan data contoh dalam salinan sementara, dengan aktiviti baharu setiap beberapa saat. Cubalah mana-mana borang; tiada apa yang disimpan, dan rekod sebenar anda kembali apabila demo dihentikan.",
    "Thread & Thrift · Theme 6: Waste-to-Community Value · Sunway University community service":
      "Thread & Thrift · Tema 6: Sisa kepada Nilai Komuniti · Khidmat komuniti Universiti Sunway",

    // ---------- dashboard ----------
    "Fabric diverted": "Fabrik dilencongkan",
    "kilograms": "kilogram",
    "Items made": "Barang dihasilkan",
    "tote bags, rags & more": "beg jinjing, kain buruk & lain-lain",
    "Blocks taking part": "Blok yang menyertai",
    "distinct blocks logged": "blok berbeza direkodkan",
    "Sessions run": "Sesi dijalankan",
    "sessions logged": "sesi direkodkan",
    "CO₂ saved": "CO₂ dijimatkan",
    "How CO2 saved is estimated": "Cara anggaran CO2 yang dijimatkan",
    "Estimated at 3.2&nbsp;kg CO₂e avoided per kg of textile diverted from landfill and reused. This is a conservative figure: published studies range from about 3 to 25&nbsp;kg CO₂e per kg (Moazzem et al., 2020, <i>Resources, Conservation and Recycling</i>; INTEXTER/UPC, 2022). Treat it as illustrative, not audited.":
      "Dianggarkan 3.2&nbsp;kg CO₂e dielakkan bagi setiap kg tekstil yang dilencongkan daripada tapak pelupusan dan diguna semula. Angka ini konservatif: kajian yang diterbitkan mencatatkan antara kira-kira 3 hingga 25&nbsp;kg CO₂e sekilogram (Moazzem et al., 2020, <i>Resources, Conservation and Recycling</i>; INTEXTER/UPC, 2022). Anggap ia sebagai gambaran, bukan angka yang diaudit.",
    "kg CO₂e, estimated": "kg CO₂e, anggaran",
    "Sustainability index": "Indeks kelestarian",
    "How the sustainability index is scored": "Cara indeks kelestarian dikira",
    "Scored out of 100 for this calendar month: 40 points for kg collected, 30 for items made, and 15 each for participants and volunteers at the month's best-attended session. The first month with a session aims for 20&nbsp;kg, 24 items and 12 of each; later months 15&nbsp;kg, 18 items and 8 of each. Weight and attendance targets come from the Project Plan; item targets apply its output ratio of 30 items per 25&nbsp;kg. In demo mode it scores the sample data.":
      "Markah daripada 100 untuk bulan kalendar ini: 40 mata untuk kg yang dikumpul, 30 untuk barang yang dihasilkan, dan 15 setiap satu untuk peserta dan sukarelawan pada sesi paling ramai bulan itu. Bulan pertama yang ada sesi menyasarkan 20&nbsp;kg, 24 barang dan 12 orang bagi setiap satu; bulan berikutnya 15&nbsp;kg, 18 barang dan 8 orang bagi setiap satu. Sasaran berat dan kehadiran diambil daripada Pelan Projek; sasaran barang menggunakan nisbah hasilnya iaitu 30 barang bagi setiap 25&nbsp;kg. Dalam mod demo, ia mengira data contoh.",
    "out of 100, this month": "daripada 100, bulan ini",
    "Fabric reused": "Fabrik diguna semula",
    "target: at least 70%": "sasaran: sekurang-kurangnya 70%",
    "Latest attendance": "Kehadiran terkini",
    "participants + volunteers": "peserta + sukarelawan",
    "Satisfaction": "Kepuasan",
    "average after a session, out of 5": "purata selepas sesi, daripada 5",
    "Fabric collected by month": "Fabrik dikumpul mengikut bulan",
    "What we've made": "Apa yang telah kami hasilkan",
    "Sales by week": "Jualan mengikut minggu",
    "Recent activity": "Aktiviti terkini",
    "Where items went": "Ke mana barang pergi",

    // ---------- forms: shared ----------
    "Date": "Tarikh",
    "(optional)": "(pilihan)",
    "Notes": "Catatan",
    "Choose one…": "Pilih satu…",
    "Quantity": "Kuantiti",
    "Where it went": "Ke mana ia pergi",
    "Sale amount (RM)": "Jumlah jualan (RM)",
    "e.g. 12": "cth. 12",

    // ---------- drop-off ----------
    "Log a fabric drop-off": "Rekod sumbangan fabrik",
    "For data stewards logging what residents bring in. Add a row for each fabric type in this drop-off.":
      "Untuk pengurus data yang merekod apa yang dibawa oleh penduduk. Tambah satu baris bagi setiap jenis fabrik dalam sumbangan ini.",
    "Block": "Blok",
    "e.g. Block 6": "cth. Blok 6",
    "Donor name": "Nama penderma",
    "e.g. Mrs. Lim": "cth. Puan Lim",
    "Fabric types & weight": "Jenis fabrik & berat",
    "+ Add another fabric type": "+ Tambah jenis fabrik lain",
    "Condition, anything worth noting": "Keadaan, apa-apa yang perlu dicatat",
    "Log drop-off": "Rekod sumbangan",
    "Recent drop-offs": "Sumbangan terkini",
    "Fabric type": "Jenis fabrik",
    "Fabric type…": "Jenis fabrik…",
    "Weight in kilograms": "Berat dalam kilogram",
    "Remove this fabric row": "Buang baris fabrik ini",

    // ---------- finished item ----------
    "Record what came out of a sewing session.": "Rekod hasil daripada sesi menjahit.",
    "Item type": "Jenis barang",
    "e.g. 4": "cth. 4",
    "Made by": "Dibuat oleh",
    "e.g. Pak Karim's sewing group": "cth. Kumpulan jahitan Pak Karim",
    "Log item": "Rekod barang",
    "Hand over stock": "Serah stok",
    "Move items marked “Still with us” to where they went.":
      "Pindahkan barang bertanda “Masih bersama kami” ke tempat ia pergi.",
    "Item in stock": "Barang dalam stok",
    "Date handed over": "Tarikh diserahkan",
    "Record hand-over": "Rekod penyerahan",
    "Recent items": "Barang terkini",

    // ---------- session ----------
    "Fill this in at the end of each sewing circle: who came, and how much fabric was used.":
      "Isi borang ini pada akhir setiap bulatan jahitan: siapa yang hadir, dan berapa banyak fabrik digunakan.",
    "Resident participants": "Peserta penduduk",
    "Volunteers": "Sukarelawan",
    "Fabric used in sewing (kg)": "Fabrik digunakan untuk menjahit (kg)",
    "What went well, what to change": "Apa yang berjalan baik, apa yang perlu diubah",
    "Log session": "Rekod sesi",

    // ---------- feedback ----------
    "Record feedback": "Rekod maklum balas",
    "Ask before and after a session. No names are collected.": "Tanya sebelum dan selepas sesi. Tiada nama dikumpul.",
    "When asked": "Bila ditanya",
    "Who": "Siapa",
    "5 - Very happy": "5 - Sangat gembira",
    "4 - Happy": "4 - Gembira",
    "3 - Okay": "3 - Biasa",
    "2 - Unhappy": "2 - Tidak gembira",
    "1 - Very unhappy": "1 - Sangat tidak gembira",
    "Comment": "Komen",
    "Save feedback": "Simpan maklum balas",
    "Responses": "Respons",

    // ---------- donors ----------
    "Everyone who has dropped off fabric so far, built automatically from drop-off records.":
      "Semua orang yang telah menyumbang fabrik setakat ini, disusun secara automatik daripada rekod sumbangan.",
    "Search donors": "Cari penderma",
    "Search by name or block…": "Cari mengikut nama atau blok…",

    // ---------- stakeholders ----------
    "Add a stakeholder": "Tambah pihak berkepentingan",
    "Community leaders, management contacts, shop partners: anyone coordinating the programme.":
      "Pemimpin komuniti, wakil pengurusan, rakan kedai: sesiapa sahaja yang menyelaras program ini.",
    "Name": "Nama",
    "Role": "Peranan",
    "Contact": "Hubungan",
    "Phone / WhatsApp": "Telefon / WhatsApp",
    "e.g. Approves ground floor space bookings": "cth. Meluluskan tempahan ruang tingkat bawah",
    "Add stakeholder": "Tambah pihak berkepentingan",
    "Directory": "Direktori",

    // ---------- stored values (labels only; records keep the English) ----------
    "Tote bag": "Beg jinjing",
    "Cleaning rag": "Kain pembersih",
    "Cushion cover": "Sarung kusyen",
    "Table sheet": "Alas meja",
    "Coin pouch": "Dompet syiling",
    "Patchwork blanket": "Selimut tampal",
    "Kids' clothing": "Pakaian kanak-kanak",
    "Other": "Lain-lain",
    "Returned to donor": "Dipulangkan kepada penderma",
    "Family in need": "Keluarga memerlukan",
    "Local shop": "Kedai tempatan",
    "Sold": "Dijual",
    "Still with us": "Masih bersama kami",
    "Unrecorded": "Tidak direkodkan",
    "Cotton": "Kapas",
    "Denim": "Denim",
    "Polyester / synthetic blend": "Poliester / campuran sintetik",
    "Linen": "Linen",
    "Wool": "Bulu biri-biri",
    "Silk / satin": "Sutera / satin",
    "Mixed or unsorted": "Campuran atau belum diasingkan",
    "Before": "Sebelum",
    "After": "Selepas",
    "Participant": "Peserta",
    "Volunteer": "Sukarelawan",
    "Family member": "Ahli keluarga",
    "Community leader": "Pemimpin komuniti",
    "Community Leader": "Pemimpin Komuniti",
    "Building Management": "Pengurusan Bangunan",
    "Shop Partner": "Rakan Kedai",
    "Volunteer Coordinator": "Penyelaras Sukarelawan",

    // ---------- sync pill ----------
    "Connecting…": "Menyambung…",
    "Saving isn't available here": "Penyimpanan tidak tersedia di sini",
    "Demo · sample data, nothing is saved": "Demo · data contoh, tiada yang disimpan",
    "Some data couldn't load": "Sebahagian data tidak dapat dimuatkan",
    "Still connecting; figures may be out of date": "Masih menyambung; angka mungkin tidak terkini",
    "Loading…": "Memuatkan…",
    "Offline · saved on this device only": "Luar talian · disimpan pada peranti ini sahaja",
    "Offline · lost when this page closes": "Luar talian · hilang apabila halaman ini ditutup",
    "Live · view only": "Langsung · lihat sahaja",
    "Live · saved for everyone": "Langsung · disimpan untuk semua",

    // ---------- export ----------
    "Records are still loading. Try again in a moment.": "Rekod masih dimuatkan. Cuba lagi sebentar lagi.",
    "Saved {file}": "Disimpan {file}",
    "The download didn't go through.": "Muat turun tidak berjaya.",
    "Downloads aren't available here, so the CSV was copied to your clipboard. Paste it into a spreadsheet.":
      "Muat turun tidak tersedia di sini, jadi CSV telah disalin ke papan keratan anda. Tampalkannya ke dalam hamparan.",
    "Couldn't export from this view.": "Tidak dapat mengeksport dari paparan ini.",
    "Demo mode couldn't start on this page.": "Mod demo tidak dapat dimulakan di halaman ini.",

    // ---------- loading gate ----------
    "Couldn't load drop-offs right now. Reload the page to try again.": "Tidak dapat memuatkan sumbangan sekarang. Muat semula halaman untuk mencuba lagi.",
    "Couldn't load finished items right now. Reload the page to try again.": "Tidak dapat memuatkan barang siap sekarang. Muat semula halaman untuk mencuba lagi.",
    "Couldn't load stakeholders right now. Reload the page to try again.": "Tidak dapat memuatkan pihak berkepentingan sekarang. Muat semula halaman untuk mencuba lagi.",
    "Couldn't load sessions right now. Reload the page to try again.": "Tidak dapat memuatkan sesi sekarang. Muat semula halaman untuk mencuba lagi.",
    "Couldn't load feedback right now. Reload the page to try again.": "Tidak dapat memuatkan maklum balas sekarang. Muat semula halaman untuk mencuba lagi.",
    "Still connecting…": "Masih menyambung…",

    // ---------- stats ----------
    "{p} participants, {v} volunteers": "{p} peserta, {v} sukarelawan",
    "after a session (before: {n})": "selepas sesi (sebelum: {n})",

    // ---------- charts ----------
    "{month}: {kg} kg": "{month}: {kg} kg",
    "Kilograms of fabric collected by month: {list}": "Kilogram fabrik dikumpul mengikut bulan: {list}",
    "No drop-offs logged yet. Log one from the “Log a drop-off” tab and it will show up here.":
      "Belum ada sumbangan direkodkan. Rekod satu dari tab “Rekod sumbangan” dan ia akan dipaparkan di sini.",
    "This month: ": "Bulan ini: ",
    " of the {n} kg target": " daripada sasaran {n} kg",
    "No finished items logged yet. They'll show up here once a session's done.":
      "Belum ada barang siap direkodkan. Ia akan dipaparkan di sini selepas sesi selesai.",
    "Once items are logged, this shows how many went back to donors, to families, to shops or were sold.":
      "Setelah barang direkodkan, ini menunjukkan berapa banyak yang dipulangkan kepada penderma, diberi kepada keluarga, ke kedai atau dijual.",
    "No sales logged yet. Mark an item's destination as “Sold” with an amount to see weekly sales here.":
      "Belum ada jualan direkodkan. Tandakan destinasi barang sebagai “Dijual” beserta jumlahnya untuk melihat jualan mingguan di sini.",
    "Sales are logged but none have a valid date.": "Jualan telah direkodkan tetapi tiada yang mempunyai tarikh yang sah.",
    "Week of {date}: RM {amount}": "Minggu {date}: RM {amount}",
    "Sales in ringgit by week: {list}": "Jualan dalam ringgit mengikut minggu: {list}",
    "All time: ": "Keseluruhan: ",
    " from {n} item sold": " daripada {n} barang dijual",
    " from {n} items sold": " daripada {n} barang dijual",

    // ---------- delete buttons ----------
    "Confirm: {what}": "Sahkan: {what}",
    "Remove?": "Buang?",
    "Remove": "Buang",
    "Confirm remove": "Sahkan buang",
    "Removed.": "Telah dibuang.",

    // ---------- activity log ----------
    "from {name}": "daripada {name}",
    "by {name}": "oleh {name}",
    "Fabric logged": "Fabrik direkodkan",
    "item": "barang",
    "Drop-off": "Sumbangan",
    "Made": "Dibuat",
    "Remove this drop-off ({text})": "Buang sumbangan ini ({text})",
    "Remove this item entry ({text})": "Buang catatan barang ini ({text})",
    "Nothing logged yet. Activity appears here as soon as the first drop-off or item is logged.":
      "Belum ada apa-apa direkodkan. Aktiviti dipaparkan di sini sebaik sahaja sumbangan atau barang pertama direkodkan.",
    "Show fewer": "Tunjuk lebih sedikit",
    "Show all {n} entries": "Tunjuk kesemua {n} catatan",

    // ---------- sessions & feedback lists ----------
    "No sessions logged yet.": "Belum ada sesi direkodkan.",
    "{p} participants · {v} volunteers · {kg} kg used": "{p} peserta · {v} sukarelawan · {kg} kg digunakan",
    "Remove session on {date}": "Buang sesi pada {date}",
    "No feedback recorded yet.": "Belum ada maklum balas direkodkan.",
    "{when}: {mean} average, SD {sd} ({n})": "{when}: purata {mean}, SP {sd} ({n})",
    "{when}: none yet": "{when}: belum ada",
    "Remove this response": "Buang respons ini",

    // ---------- recent drop-offs & items ----------
    "No drop-offs logged yet. Each one appears here as soon as it's saved.":
      "Belum ada sumbangan direkodkan. Setiap satu dipaparkan di sini sebaik sahaja disimpan.",
    "This month: {kg} kg from {n} drop-off, against a {target} kg target":
      "Bulan ini: {kg} kg daripada {n} sumbangan, berbanding sasaran {target} kg",
    "This month: {kg} kg from {n} drop-offs, against a {target} kg target":
      "Bulan ini: {kg} kg daripada {n} sumbangan, berbanding sasaran {target} kg",
    "Remove drop-off of {kg} kg": "Buang sumbangan {kg} kg",
    "No items logged yet. Each one appears here as soon as it's saved.":
      "Belum ada barang direkodkan. Setiap satu dipaparkan di sini sebaik sahaja disimpan.",
    "Made this month: {made} of {target} · in stock: {stock}": "Dihasilkan bulan ini: {made} daripada {target} · dalam stok: {stock}",
    "Remove item entry {title}": "Buang catatan barang {title}",

    // ---------- stock ----------
    "Nothing in stock": "Tiada stok",
    "{qty}× {type}, made {date}": "{qty}× {type}, dibuat {date}",
    " by {name}": " oleh {name}",

    // ---------- donors list ----------
    "No drop-offs logged yet. Donors appear here automatically.": "Belum ada sumbangan direkodkan. Penderma akan dipaparkan di sini secara automatik.",
    "Unspecified donor": "Penderma tidak dinyatakan",
    "{n} match": "{n} padanan",
    "{n} matches": "{n} padanan",
    "{n} named donor": "{n} penderma bernama",
    "{n} named donors": "{n} penderma bernama",
    "No donors match “{q}”.": "Tiada penderma sepadan dengan “{q}”.",
    "Block not recorded": "Blok tidak direkodkan",
    " visit": " lawatan",
    " visits": " lawatan",
    "last {date}": "terakhir {date}",

    // ---------- stakeholders list ----------
    "No stakeholders added yet. Use the form to add the first one.": "Belum ada pihak berkepentingan ditambah. Gunakan borang untuk menambah yang pertama.",
    "Unnamed": "Tanpa nama",
    "Remove {name}": "Buang {name}",

    // ---------- write errors ----------
    "You have view-only access to this page, so you can't save entries. Ask the page owner for Contributor access.":
      "Anda hanya mempunyai akses lihat sahaja untuk halaman ini, jadi anda tidak boleh menyimpan catatan. Minta akses Penyumbang daripada pemilik halaman.",
    "You have view-only access to this page, so you can't remove entries. Ask the page owner for Contributor access.":
      "Anda hanya mempunyai akses lihat sahaja untuk halaman ini, jadi anda tidak boleh membuang catatan. Minta akses Penyumbang daripada pemilik halaman.",
    "This browser's storage is full, so this couldn't be saved. Export the data as CSV, then clear old records.":
      "Storan pelayar ini penuh, jadi ini tidak dapat disimpan. Eksport data sebagai CSV, kemudian padam rekod lama.",
    "The ledger's storage is full, so this couldn't be saved. Export the data, then ask the page owner to clear old records.":
      "Storan lejar penuh, jadi ini tidak dapat disimpan. Eksport data, kemudian minta pemilik halaman memadam rekod lama.",
    "Too many changes at once. Wait a few seconds and try again.": "Terlalu banyak perubahan serentak. Tunggu beberapa saat dan cuba lagi.",
    "This page lost its connection to the ledger. Reload the page to reconnect.":
      "Halaman ini terputus sambungan dengan lejar. Muat semula halaman untuk menyambung semula.",
    "Couldn't save just now. Check your connection and try again.": "Tidak dapat menyimpan sekarang. Semak sambungan anda dan cuba lagi.",
    "Couldn't remove just now. Check your connection and try again.": "Tidak dapat membuang sekarang. Semak sambungan anda dan cuba lagi.",
    "You have view-only access to this page, so new entries can't be saved here.":
      "Anda hanya mempunyai akses lihat sahaja untuk halaman ini, jadi catatan baharu tidak boleh disimpan di sini.",
    "Still connecting to the ledger. Try again in a moment.": "Masih menyambung ke lejar. Cuba lagi sebentar lagi.",
    "Saving isn't available here.": "Penyimpanan tidak tersedia di sini.",
    "You have view-only access, so entries can't be saved.": "Anda hanya mempunyai akses lihat sahaja, jadi catatan tidak boleh disimpan.",
    "Saving…": "Menyimpan…",
    "Connecting to the ledger…": "Menyambung ke lejar…",

    // ---------- form validation & confirmations ----------
    "Pick a fabric type for each weight.": "Pilih jenis fabrik bagi setiap berat.",
    "Enter a weight between 0.1 and 1000 kg for each fabric type.": "Masukkan berat antara 0.1 hingga 1000 kg bagi setiap jenis fabrik.",
    "Total ": "Jumlah ",
    "Add at least one fabric type with its weight.": "Tambah sekurang-kurangnya satu jenis fabrik beserta beratnya.",
    "Enter the date of the drop-off.": "Masukkan tarikh sumbangan.",
    "Logged {kg} kg. Thank you!": "{kg} kg direkodkan. Terima kasih!",
    "Enter the date.": "Masukkan tarikh.",
    "Choose the item type.": "Pilih jenis barang.",
    "Quantity must be a whole number of 1 or more.": "Kuantiti mestilah nombor bulat 1 atau lebih.",
    "Choose where it went.": "Pilih ke mana ia pergi.",
    "Enter the sale amount.": "Masukkan jumlah jualan.",
    "Logged {qty}× {type}. Nice work!": "{qty}× {type} direkodkan. Syabas!",
    "Enter a name.": "Masukkan nama.",
    "Pick a role.": "Pilih peranan.",
    "Added {name}.": "{name} telah ditambah.",
    "Enter the number of participants (0 or more).": "Masukkan bilangan peserta (0 atau lebih).",
    "Enter the number of volunteers (0 or more).": "Masukkan bilangan sukarelawan (0 atau lebih).",
    "Enter the kg of fabric used (0 or more).": "Masukkan kg fabrik yang digunakan (0 atau lebih).",
    "Session logged.": "Sesi direkodkan.",
    "Choose before or after.": "Pilih sebelum atau selepas.",
    "Choose who answered.": "Pilih siapa yang menjawab.",
    "Choose a rating.": "Pilih penilaian.",
    "Saved. Thank you!": "Disimpan. Terima kasih!",
    "Choose an item in stock.": "Pilih barang dalam stok.",
    "Enter a date on or after the day it was made.": "Masukkan tarikh pada atau selepas hari ia dibuat.",
    "Enter a whole number, no more than you have in stock.": "Masukkan nombor bulat, tidak melebihi jumlah dalam stok.",
    "Recorded.": "Direkodkan.",
  };

  const MONTHS = {
    en: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
    ms: ["Jan","Feb","Mac","Apr","Mei","Jun","Jul","Ogo","Sep","Okt","Nov","Dis"],
  };

  let lang = "en";
  try { if (localStorage.getItem(STORE_KEY) === "ms") lang = "ms"; } catch (e) { /* storage blocked: English */ }

  function t(key, vars) {
    let s = (lang === "ms" && Object.prototype.hasOwnProperty.call(MS, key)) ? MS[key] : key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
    return s;
  }
  // Stored values are free text in old records, so anything unknown is shown as typed.
  function tv(value) {
    return typeof value === "string" && lang === "ms" && Object.prototype.hasOwnProperty.call(MS, value.trim()) ? MS[value.trim()] : value;
  }

  // ---------- static page text ----------
  // The English is copied into the marker attribute the first time, so clones (fabric rows) keep it too.
  function translateTree(root) {
    const list = Array.from(root.querySelectorAll("[data-i18n], [data-i18n-html], [data-i18n-attr]"));
    if (root.matches && root.matches("[data-i18n], [data-i18n-html], [data-i18n-attr]")) list.unshift(root);
    list.forEach((node) => {
      if (node.hasAttribute("data-i18n")) {
        if (!node.getAttribute("data-i18n")) node.setAttribute("data-i18n", node.textContent.trim());
        node.textContent = t(node.getAttribute("data-i18n"));
      }
      if (node.hasAttribute("data-i18n-html")) {
        if (!node.getAttribute("data-i18n-html")) node.setAttribute("data-i18n-html", node.innerHTML.trim().replace(/\s+/g, " "));
        node.innerHTML = t(node.getAttribute("data-i18n-html"));
      }
      (node.getAttribute("data-i18n-attr") || "").split(",").map((a) => a.trim()).filter(Boolean).forEach((a) => {
        const src = "data-i18n-" + a;
        if (!node.hasAttribute(src)) node.setAttribute(src, node.getAttribute(a) || "");
        node.setAttribute(a, t(node.getAttribute(src)));
      });
    });
  }

  function applyStatic() {
    document.documentElement.lang = lang;
    document.title = t("Thread & Thrift Ledger");
    translateTree(document.body);
    const tpl = document.getElementById("fabric-row-template");
    if (tpl) translateTree(tpl.content);
    document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  }

  function set(next) {
    next = next === "ms" ? "ms" : "en";
    if (next === lang) return;
    lang = next;
    try { localStorage.setItem(STORE_KEY, lang); } catch (e) { /* not remembered, still switches */ }
    applyStatic();
    document.dispatchEvent(new CustomEvent("langchange", { detail: { lang } }));
  }

  function init() {
    applyStatic();
    document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => set(b.dataset.lang)));
  }

  window.LedgerI18n = {
    t, tv, set, translateTree,
    months: () => MONTHS[lang],
    get lang() { return lang; },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
