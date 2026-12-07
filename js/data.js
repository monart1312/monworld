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

  let lastCatch = 0;
  const catchUp = (force) => {
    if (!force && Date.now() - lastCatch < 1500) return; // evita dobles disparos
    lastCatch = Date.now();
    engine.flush(); engine.pull();
    if (force) remote.reconnect(); // tras congelarse, el socket de tiempo real suele estar muerto
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) catchUp(true); });
  addEventListener('pageshow', () => catchUp(true));
  addEventListener('online', () => catchUp(true));
  addEventListener('focus', () => catchUp());
  // iOS (app en pantalla de inicio) congela la página en segundo plano y sus eventos de visibilidad
  // no siempre son fiables: detectamos el "salto de tiempo" al descongelarse y nos ponemos al día.
  let tick = Date.now();
  setInterval(() => {
    const now = Date.now();
    if (now - tick > 15000) catchUp(true);
    tick = now;
  }, 5000);
  setInterval(() => { if (!document.hidden) catchUp(); }, FALLBACK_PULL_MS);

  engine.startRealtime();
  catchUp();
  return engine;
}
