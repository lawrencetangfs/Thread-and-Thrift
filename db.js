/* Thread & Thrift Ledger: a small in-browser database.
   It offers the same calls app.js makes on the live artifact database
   (collection, doc, set, delete, orderBy, limit, onSnapshot), so the page runs
   unchanged on either one.

   LedgerDB.local(key)   saves in this browser's storage (offline use); falls back
                         to memory, with persistent: false, where storage is blocked
   LedgerDB.memory(data) keeps everything in memory (demo mode); gone on reload */
(() => {
  "use strict";

  const clone = (o) => JSON.parse(JSON.stringify(o));
  let seq = 0;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + (seq++).toString(36);

  function openStorage(key) {
    try {
      const s = window.localStorage;
      s.setItem(key + ":probe", "1");
      s.removeItem(key + ":probe");
      return s;
    } catch (e) {
      return null;   // private mode, sandboxed frame, or storage switched off
    }
  }

  function create(opts) {
    const storage = opts.key ? openStorage(opts.key) : null;
    const read = () => {
      try { return (storage && JSON.parse(storage.getItem(opts.key) || "{}")) || {}; } catch (e) { return {}; }
    };
    let data = opts.seed ? clone(opts.seed) : read();
    const listeners = new Set();

    function persist() {
      if (!storage) return;
      try {
        storage.setItem(opts.key, JSON.stringify(data));
      } catch (e) {
        const err = new Error("This browser's storage is full.");
        err.code = "quota_exceeded";
        throw err;
      }
    }

    function snapshotFor(l) {
      let docs = Object.entries(data[l.col] || {}).map(([id, d]) => ({ id, d }));
      if (l.field) {
        docs.sort((a, b) => {
          const x = a.d[l.field] ?? "", y = b.d[l.field] ?? "";
          const c = x < y ? -1 : x > y ? 1 : 0;
          return l.dir === "desc" ? -c : c;
        });
      }
      if (l.limit) docs = docs.slice(0, l.limit);
      return {
        docs: docs.map(({ id, d }) => ({ id, data: () => clone(d) })),
        size: docs.length,
        empty: docs.length === 0,
        metadata: { fromCache: false },
      };
    }

    // Snapshots arrive asynchronously, as they do from a real database.
    const deliver = (l) => queueMicrotask(() => { if (l.active) l.next(snapshotFor(l)); });
    const emit = (col) => listeners.forEach((l) => { if (!col || l.col === col) deliver(l); });

    // Another tab of the same page changed the offline ledger.
    if (storage) {
      window.addEventListener("storage", (e) => {
        if (e.key !== opts.key) return;
        data = read();
        emit(null);
      });
    }

    function query(col, field, dir, limit) {
      return {
        orderBy: (f, d) => query(col, f, d === "desc" ? "desc" : "asc", limit),
        limit: (n) => query(col, field, dir, n),
        onSnapshot(next) {
          const l = { col, field, dir, limit, next, active: true };
          listeners.add(l);
          deliver(l);
          return () => { l.active = false; listeners.delete(l); };
        },
      };
    }

    function change(col, id, value) {
      const table = data[col] || (data[col] = {});
      const had = Object.prototype.hasOwnProperty.call(table, id), prev = table[id];
      if (value === undefined) delete table[id]; else table[id] = clone(value);
      try {
        persist();
      } catch (e) {
        if (had) table[id] = prev; else delete table[id];
        throw e;
      }
      emit(col);
    }

    return {
      kind: opts.kind,
      persistent: !!storage,
      collection(col) {
        return Object.assign(query(col, null, "asc", 0), {
          doc(id) {
            const docId = id || newId();
            return {
              id: docId,
              set: async (value) => change(col, docId, value),
              delete: async () => { if (data[col] && docId in data[col]) change(col, docId, undefined); },
            };
          },
        });
      },
    };
  }

  window.LedgerDB = {
    local: (key) => create({ key, kind: "local" }),
    memory: (seed) => create({ seed: seed || {}, kind: "memory" }),
  };
})();
