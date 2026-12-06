// MONWORLD · motor de sincronización local-first.
// Modelo: rows = último estado confirmado por el servidor; outbox = parches locales pendientes.
// Vista = rows + parches pendientes encima. Gana el último cambio por campo (orden del servidor).

const OVERLAP_MS = 5000; // el pull repasa 5 s hacia atrás para no perder commits lentos

export class SyncEngine {
  constructor({ remote, storage, tables, retryMs = 2000, autoFlush = false }) {
    this.remote = remote;
    this.storage = storage;
    this.tables = tables;
    this.retryMs = retryMs;
    this.autoFlush = autoFlush;
    this.rows = {};      // table -> { id: row }
    this.cursor = {};    // table -> ISO updated_at máx visto
    this.outbox = [];    // [{ opId, table, id, kind, patch }]
    this.listeners = new Set();
    this._flushing = null;
    this._retry = 0;
    this._timer = null;
    this.status = 'idle'; // idle | syncing | offline | error
  }

  async init() {
    for (const t of this.tables) {
      this.rows[t] = (await this.storage.get('rows:' + t)) || {};
      this.cursor[t] = (await this.storage.get('cursor:' + t)) || null;
    }
    this.outbox = (await this.storage.get('outbox')) || [];
    this._emit();
  }

  // ---------- lectura ----------
  get(table, id) {
    const base = this.rows[table]?.[id];
    let row = base ? { ...base } : null;
    for (const op of this.outbox) {
      if (op.table === table && op.id === id) row = { ...(row || {}), ...op.patch };
    }
    return row;
  }

  list(table, { includeDeleted = false } = {}) {
    const ids = new Set(Object.keys(this.rows[table] || {}));
    for (const op of this.outbox) if (op.table === table) ids.add(op.id);
    const out = [];
    for (const id of ids) {
      const r = this.get(table, id);
      if (r && (includeDeleted || !r.deleted_at)) out.push(r);
    }
    return out;
  }

  pending() { return this.outbox.length; }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(info) { for (const fn of this.listeners) { try { fn(info); } catch (e) { console.error(e); } } }

  // ---------- escritura ----------
  async create(table, row) {
    if (!row.id) row = { ...row, id: newId() };
    return this._queue(table, row.id, 'insert', { ...row });
  }

  async update(table, id, patch) {
    return this._queue(table, id, 'update', { ...patch });
  }

  async remove(table, id) {
    return this._queue(table, id, 'update', { deleted_at: new Date().toISOString() });
  }

  async _queue(table, id, kind, patch) {
    delete patch.updated_at; // lo decide el servidor
    const last = [...this.outbox].reverse().find((o) => o.table === table && o.id === id);
    if (last && !last.inflight) {
      Object.assign(last.patch, patch); // junta ediciones seguidas
    } else {
      this.outbox.push({ opId: newId(), table, id, kind: this.rows[table]?.[id] ? 'update' : kind, patch });
    }
    await this._saveOutbox();
    this._emit({ table, id, local: true });
    if (this.autoFlush) this._schedule(0);
    return this.get(table, id);
  }

  // ---------- subida ----------
  flush() {
    if (!this._flushing) this._flushing = this._flush().finally(() => { this._flushing = null; });
    return this._flushing;
  }

  async _flush() {
    if (!this.outbox.length) return;
    this._setStatus('syncing');
    while (this.outbox.length) {
      const op = this.outbox[0];
      op.inflight = true;
      try {
        let res;
        if (op.kind === 'update') {
          res = await this.remote.update(op.table, op.id, op.patch);
          if (!res) res = await this.remote.insert(op.table, { id: op.id, ...this.get(op.table, op.id) });
        } else {
          res = await this.remote.insert(op.table, { ...op.patch, id: op.id });
        }
        this.outbox.shift();
        if (res) this._acceptServerRow(op.table, res);
        await this._saveOutbox();
        await this._saveTable(op.table);
        this._retry = 0;
      } catch (err) {
        op.inflight = false;
        this._setStatus(isOffline(err) ? 'offline' : 'error');
        this._retry = Math.min(this._retry + 1, 6);
        if (this.autoFlush) this._schedule(this.retryMs * 2 ** (this._retry - 1));
        return;
      }
    }
    this._setStatus('idle');
    this._emit({});
  }

  _schedule(ms) {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.flush(), ms);
  }

  // ---------- bajada ----------
  async pull() {
    let changed = false;
    for (const t of this.tables) {
      const since = this.cursor[t]
        ? new Date(Date.parse(this.cursor[t]) - OVERLAP_MS).toISOString()
        : null;
      let rows;
      try { rows = await this.remote.select(t, since); }
      catch (err) { this._setStatus(isOffline(err) ? 'offline' : 'error'); return false; }
      for (const r of rows) changed = this._acceptServerRow(t, r) || changed;
      await this._saveTable(t);
    }
    if (changed) this._emit({ remote: true });
    if (this.status !== 'syncing') this._setStatus('idle');
    return changed;
  }

  startRealtime() {
    this._unsubs = this.tables.map((t) =>
      this.remote.subscribe(t, async (row) => {
        if (this._acceptServerRow(t, row)) {
          await this._saveTable(t);
          this._emit({ table: t, id: row.id, remote: true });
        }
      })
    );
  }

  stopRealtime() { (this._unsubs || []).forEach((u) => u && u()); this._unsubs = []; }

  _acceptServerRow(table, row) {
    const cur = this.rows[table][row.id];
    if (cur && cur.updated_at && row.updated_at && row.updated_at < cur.updated_at) return false;
    if (cur && cur.updated_at === row.updated_at) return false;
    this.rows[table][row.id] = row;
    if (!this.cursor[table] || row.updated_at > this.cursor[table]) this.cursor[table] = row.updated_at;
    return true;
  }

  // ---------- persistencia ----------
  async _saveOutbox() {
    await this.storage.set('outbox', this.outbox.map(({ inflight, ...o }) => o));
  }
  async _saveTable(t) {
    await this.storage.set('rows:' + t, this.rows[t]);
    await this.storage.set('cursor:' + t, this.cursor[t]);
  }

  _setStatus(s) {
    if (this.status === s) return;
    this.status = s;
    this._emit({ status: s });
  }
}

export function newId() {
  return globalThis.crypto?.randomUUID?.() ||
    'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

function isOffline(err) {
  return (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    /offline|fetch|network/i.test(String(err && (err.message || err)));
}
