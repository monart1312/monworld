// MONWORLD · capa de datos: Supabase + login + motor de sync + disparadores.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SyncEngine } from './sync.js';
import { idbStorage, persistStorage } from './store.js';
import { supabaseRemote } from './remote-supabase.js';

export const SB_URL = 'https://thdrxultsryfpfgfndbk.supabase.co';
export const SB_KEY = 'sb_publishable_PfgEElip7nsGYE1KLmSqVw_Hflh2FC9';
export const TABLES = ['mw_tasks', 'mw_events', 'mw_projects', 'mw_milestones', 'mw_missions', 'mw_inbox', 'mw_settings'];
const FALLBACK_PULL_MS = 60000;

export const sb = createClient(SB_URL, SB_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  realtime: { worker: true }, // el latido sigue vivo con la pestaña en segundo plano
});

// ---------- login por código de 6 dígitos (funciona dentro de la app del iPhone) ----------
export async function sendCode(email) {
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}
export async function verifyCode(email, token) {
  const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
  return data.session;
}
export async function currentSession() {
  const { data } = await sb.auth.getSession();
  return data.session;
}
export const signOut = () => sb.auth.signOut();

// ---------- arranque del motor ----------
export async function startSync(session) {
  const uid = session.user.id;
  await sb.rpc('mw_claim_orphans').then(() => {}, () => {}); // asigna datos migrados (solo 1ª vez)
  persistStorage();

  let engine;
  const remote = supabaseRemote(sb, () => uid, {
    onRealtimeStatus: (st) => {
      if (st === 'SUBSCRIBED') engine?.pull();           // al (re)conectar, ponerse al día
      if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') {
        setTimeout(() => remote.reconnect(), 3000);
      }
    },
  });
  engine = new SyncEngine({ remote, storage: idbStorage(), tables: TABLES, autoFlush: true });
  await engine.init();

  const catchUp = () => { engine.flush(); engine.pull(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(); });
  addEventListener('online', catchUp);
  addEventListener('focus', catchUp);
  setInterval(() => { if (!document.hidden) catchUp(); }, FALLBACK_PULL_MS);

  engine.startRealtime();
  catchUp();
  return engine;
}
