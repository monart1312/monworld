// Adaptador Supabase para SyncEngine: select incremental, update parcial, insert, Realtime.
// Siempre filtra por user_id además de RLS (recomendación de rendimiento de Supabase).
const PAGE = 1000;

export function supabaseRemote(sb, getUserId, { onRealtimeStatus } = {}) {
  const handlers = new Map(); // table -> cb
  let channel = null, pending = false;

  const check = ({ data, error }) => { if (error) throw new Error(error.message || String(error)); return data; };

  function build() {
    pending = false;
    if (channel) sb.removeChannel(channel);
    const uid = getUserId();
    channel = sb.channel('mw-' + uid);
    for (const [table, cb] of handlers) {
      channel.on('postgres_changes',
        { event: '*', schema: 'public', table, filter: `user_id=eq.${uid}` },
        (p) => p.new && p.new.id && cb(p.new));
    }
    channel.subscribe((status) => onRealtimeStatus && onRealtimeStatus(status));
  }

  return {
    async select(table, since) {
      const out = [];
      for (let from = 0; ; from += PAGE) {
        let q = sb.from(table).select('*').eq('user_id', getUserId())
          .order('updated_at', { ascending: true }).range(from, from + PAGE - 1);
        if (since) q = q.gte('updated_at', since);
        const rows = check(await q);
        out.push(...rows);
        if (rows.length < PAGE) return out;
      }
    },
    async update(table, id, patch) {
      return check(await sb.from(table).update(patch).eq('id', id).select().maybeSingle());
    },
    async insert(table, row) {
      return check(await sb.from(table).upsert(row, { onConflict: 'id' }).select().single());
    },
    subscribe(table, cb) {
      handlers.set(table, cb);
      if (!pending) { pending = true; queueMicrotask(build); }
      return () => { handlers.delete(table); };
    },
    reconnect() { if (handlers.size) build(); },
    close() { if (channel) sb.removeChannel(channel); channel = null; },
  };
}
