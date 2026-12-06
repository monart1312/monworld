// Servidor falso: imita Supabase (updated_at lo pone el servidor, update parcial por id).
export function createFakeServer() {
  const tables = {};
  let clock = Date.parse('2026-12-06T10:00:00Z');
  const subs = [];
  const tick = () => new Date((clock += 1000)).toISOString();
  const t = (name) => (tables[name] ||= new Map());
  const emit = (table, row) => subs.forEach((s) => s.table === table && s.cb({ ...row }));

  function client() {
    let online = true;
    const guard = () => { if (!online) throw new Error('offline'); };
    return {
      setOnline(v) { online = v; },
      async select(table, since) {
        guard();
        return [...t(table).values()]
          .filter((r) => !since || r.updated_at >= since)
          .map((r) => ({ ...r }));
      },
      async update(table, id, patch) {
        guard();
        const row = t(table).get(id);
        if (!row) return null;
        Object.assign(row, patch, { updated_at: tick() });
        emit(table, row);
        return { ...row };
      },
      async insert(table, row) {
        guard();
        if (t(table).has(row.id)) return this.update(table, row.id, row);
        const r = { ...row, updated_at: tick() };
        t(table).set(row.id, r);
        emit(table, r);
        return { ...r };
      },
      subscribe(table, cb) { subs.push({ table, cb }); return () => {}; },
    };
  }
  return { client, tables, row: (table, id) => t(table).get(id) };
}

export function memoryStorage(init = {}) {
  const data = { ...init };
  return {
    async get(k) { return data[k] === undefined ? undefined : structuredClone(data[k]); },
    async set(k, v) { data[k] = structuredClone(v); },
    data,
  };
}
