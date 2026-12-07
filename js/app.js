// MONWORLD v2 · arranque, rutas, navegación, completar (con XP y repetición) y login.
import { h, icon, toast, wordmark, globe, addDays, AREAS } from './ui.js';
import { makeModel } from './model.js';
import { renderHoy } from './views/hoy.js';
import { renderCalendario } from './views/calendario.js';
import { renderProyectos, renderProyecto } from './views/proyectos.js';
import { renderBandeja } from './views/bandeja.js';
import { renderRevision } from './views/revision.js';
import { openCapture } from './views/capture.js';

export const APP_BUILD = '2.0.0-beta';
const TABLES = ['mw_tasks', 'mw_events', 'mw_projects', 'mw_milestones', 'mw_missions', 'mw_inbox', 'mw_settings'];
const DEMO = new URLSearchParams(location.search).has('demo') || window.MW_DEMO === true;

export const app = { model: null, user: null, state: {}, demo: DEMO };

// ---------- rutas ----------
function route() {
  const [a, b] = location.hash.slice(1).split('/');
  switch (a) {
    case 'calendario': return { tab: 'calendario', view: renderCalendario };
    case 'proyectos': return { tab: 'proyectos', view: renderProyectos };
    case 'proyecto': return { tab: 'proyectos', view: () => renderProyecto(b), key: 'proyecto/' + b };
    case 'bandeja': return { tab: 'bandeja', view: () => renderBandeja(b || ''), key: 'bandeja/' + (b || '') };
    case 'revision': return { tab: 'revision', view: renderRevision };
    default: return { tab: 'hoy', view: renderHoy };
  }
}
export function go(path) { if (location.hash.slice(1) !== path) location.hash = path; else render(); }

// ---------- acciones ----------
export async function toggleTask(t) {
  const m = app.model, e = m.engine;
  const done = !t.done;
  await e.update('mw_tasks', t.id, { done, done_at: done ? new Date().toISOString() : null });
  if (!done) return;
  juice();
  m.addXp({ kind: 'task', estimate_min: t.estimate_min });
  let undoNext = null;
  if (t.repeat && t.due_date) {
    const row = await e.create('mw_tasks', { ...strip(t), done: false, done_at: null, due_date: nextDate(t.due_date, t.repeat),
      checklist: (t.checklist || []).map((c) => ({ ...c, done: false })), created_at: new Date().toISOString() });
    undoNext = row.id;
  }
  toast(t.repeat ? 'Hecho ✓ · la siguiente ya está programada' : `Hecho ✓ +${(t.estimate_min || 0) >= 60 ? 25 : 10} XP`, {
    action: 'Deshacer', onAction: () => { e.update('mw_tasks', t.id, { done: false, done_at: null }); if (undoNext) e.remove('mw_tasks', undoNext); } });
}
const strip = ({ id, updated_at, user_id, ...rest }) => rest;
function nextDate(d, rule) {
  if (rule === 'weekly') return addDays(d, 7);
  if (rule === 'weekdays') { let x = addDays(d, 1); while ([0, 6].includes(new Date(x + 'T12:00').getDay())) x = addDays(x, 1); return x; }
  if (rule === 'monthly') { const [y, mo, da] = d.split('-').map(Number); const n = new Date(y, mo, da); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; }
  return addDays(d, 1);
}

export async function completeMilestone(x) {
  const m = app.model;
  await m.engine.update('mw_milestones', x.id, { done: !x.done, done_at: x.done ? null : new Date().toISOString() });
  if (!x.done) { m.addXp({ kind: 'milestone' }); juice(true); toast('Hito conseguido 🏁 +50 XP'); }
}

function juice(big) {
  document.body.classList.remove('juice', 'juice-big'); void document.body.offsetWidth;
  document.body.classList.add(big ? 'juice-big' : 'juice');
  navigator.vibrate?.(big ? [12, 40, 12] : 12);
}

// ---------- shell ----------
function sideLink(href, ic, label, count, key) {
  return h('a', { class: 'side-item', href: '#' + href, 'data-key': key || href }, icon(ic, 18), h('span', { class: 'nav-lbl' }, label), count ? h('span', { class: 'side-n' }, count) : null);
}

function buildShell() {
  document.getElementById('app').replaceChildren(
    h('nav', { class: 'nav-side', 'aria-label': 'Principal', id: 'side' }),
    h('main', { id: 'main', tabindex: '-1' }),
    h('nav', { class: 'nav-bottom', 'aria-label': 'Principal' },
      bottomItem('hoy', 'hoy', 'Hoy'), bottomItem('calendario', 'cal', 'Calendario'),
      h('button', { class: 'bottom-cap', 'aria-label': 'Capturar', onclick: () => openCapture() }, icon('plus', 26)),
      bottomItem('proyectos', 'proj', 'Proyectos'), bottomItem('bandeja', 'inbox', 'Bandeja')));
}
function bottomItem(tab, ic, label) {
  return h('a', { class: 'bottom-item', href: '#' + tab, 'data-tab': tab }, h('span', { class: 'bi-ic' }, icon(ic, 22), h('i', { class: 'bi-badge', 'data-badge': tab, hidden: true })), h('span', { class: 'nav-lbl' }, label));
}

function renderSide() {
  const m = app.model, c = m.counts();
  const el = document.getElementById('side'); if (!el) return;
  const active = m.projects().filter((p) => ['now', 'next'].includes(p.status));
  el.replaceChildren(
    h('a', { class: 'brand', href: '#hoy' }, wordmark()),
    h('a', { class: 'brand-mini', href: '#hoy', 'aria-label': 'MONWORLD' }, globe(30)),
    h('button', { class: 'btn primary cap-btn', onclick: () => openCapture(), 'aria-label': 'Capturar (N)' }, icon('plus', 20), h('span', { class: 'nav-lbl' }, 'Capturar'), h('kbd', {}, 'N')),
    h('div', { class: 'nav-list' },
      sideLink('bandeja', 'inbox', 'Bandeja', c.inbox, 'bandeja/'),
      sideLink('hoy', 'hoy', 'Hoy', c.today),
      sideLink('bandeja/proximo', 'upcoming', 'Próximo'),
      sideLink('calendario', 'cal', 'Calendario'),
      sideLink('bandeja/cuando', 'anytime', 'Cuando sea'),
      sideLink('bandeja/algun', 'someday', 'Algún día'),
      sideLink('bandeja/registro', 'logbook', 'Registro'),
      sideLink('revision', 'review', 'Revisión'),
      sideLink('proyectos', 'proj', 'Proyectos', 0, 'proyectos-rail')),
    h('div', { class: 'side-projects' },
      h('a', { class: 'side-h', href: '#proyectos' }, 'Proyectos'),
      Object.entries(AREAS).map(([k, a]) => {
        const ps = active.filter((p) => p.area === k);
        return ps.length ? h('div', { class: 'side-area' }, h('p', { class: 'side-area-t' }, a.label),
          ps.map((p) => h('a', { class: 'side-proj', href: '#proyecto/' + p.id, 'data-key': 'proyecto/' + p.id, style: { '--area': a.color } },
            h('i', { class: 'hdot ' + m.health(p).key }), h('span', { class: 'nav-lbl' }, p.name)))) : null;
      })),
    h('div', { class: 'sync-pill', id: 'sync-pill', role: 'status' }));
}

let raf = 0;
export function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const r = route(), hash = location.hash.slice(1) || 'hoy';
    document.body.dataset.tab = r.tab;
    renderSide();
    document.querySelectorAll('.side-item, .side-proj').forEach((a) => {
      const k = a.dataset.key;
      const on = k === hash || (k === 'bandeja/' && hash === 'bandeja') || (k === 'proyectos-rail' && r.tab === 'proyectos');
      a.setAttribute('aria-current', on ? 'page' : 'false');
    });
    document.querySelectorAll('.bottom-item').forEach((a) => a.setAttribute('aria-current', a.dataset.tab === r.tab ? 'page' : 'false'));
    const c = app.model.counts();
    document.querySelectorAll('[data-badge]').forEach((b) => { const n = b.dataset.badge === 'bandeja' ? c.inbox : 0; b.textContent = n || ''; b.hidden = !n; });
    const main = document.getElementById('main');
    const key = r.key || r.tab, y = main.dataset.key === key ? main.scrollTop : 0;
    main.dataset.key = key;
    main.replaceChildren(r.view());
    main.scrollTop = y;
    renderSync();
    document.body.setAttribute('data-ready', '');
  });
}

function renderSync() {
  const e = app.model.engine, el = document.getElementById('sync-pill');
  if (!el) return;
  const map = { idle: ['ok', app.demo ? 'Prototipo · copia de tus datos' : 'Sincronizado'], syncing: ['busy', 'Sincronizando…'], offline: ['off', 'Sin conexión · guardado aquí'], error: ['err', 'Reintentando…'] };
  const [cls, txt] = map[e.status] || map.idle;
  el.className = 'sync-pill ' + cls;
  el.textContent = txt + (e.pending() && !app.demo ? ` · ${e.pending()}` : '');
}

let lastLayout = null;
function layoutMode() {
  const w = innerWidth;
  const l = w < 768 ? 'mobile' : w < 1024 ? 'rail' : 'wide';
  document.body.dataset.layout = l;
  if (lastLayout && lastLayout !== l && app.model) render();
  lastLayout = l;
}

// ---------- login ----------
function renderLogin(data) {
  const root = document.getElementById('app');
  let email = localStorage.getItem('mw-email') || 'cosascosaspropias@gmail.com';
  const mailIn = h('input', { class: 'field', type: 'email', value: email, autocomplete: 'email', 'aria-label': 'Email' });
  const codeIn = h('input', { class: 'field code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, placeholder: '········', 'aria-label': 'Código del email' });
  codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.replace(/\D/g, ''); });
  const msg = h('p', { class: 'muted', role: 'status' });
  const step2 = h('div', { class: 'login-step', hidden: true }, h('p', {}, 'Te he enviado un código. Escríbelo aquí:'), codeIn,
    h('button', { class: 'btn primary block', onclick: async () => {
      try { msg.textContent = 'Comprobando…'; const s = await data.verifyCode(email, codeIn.value.replace(/\D/g, '')); boot(data, s); }
      catch { msg.textContent = 'Código incorrecto o caducado. Pide otro.'; }
    } }, 'Entrar'));
  const step1 = h('div', { class: 'login-step' }, mailIn,
    h('button', { class: 'btn primary block', onclick: async () => {
      email = mailIn.value.trim().toLowerCase(); localStorage.setItem('mw-email', email);
      try { msg.textContent = 'Enviando…'; await data.sendCode(email); step1.hidden = true; step2.hidden = false; msg.textContent = ''; codeIn.focus(); }
      catch (e) { msg.textContent = 'No se pudo enviar: ' + (e.message || e); }
    } }, 'Enviarme un código'));
  root.replaceChildren(h('main', { class: 'login' },
    h('div', { class: 'login-card' }, h('div', { class: 'login-logo' }, wordmark()),
      h('p', { class: 'muted' }, 'Entra una vez por dispositivo. Después se queda abierto.'), step1, step2, msg)));
  document.body.setAttribute('data-ready', '');
}

async function boot(data, session) {
  app.user = session.user;
  start(await data.startSync(session));
}

function start(engine) {
  app.model = makeModel(engine);
  buildShell();
  // No repintar mientras escribes en una ficha (para no perder el foco)
  engine.onChange(() => { if (!document.activeElement?.closest?.('.sheet-wrap') || document.activeElement.type === 'checkbox') render(); });
  render();
}

// ---------- inicio ----------
async function main() {
  layoutMode();
  addEventListener('resize', layoutMode);
  addEventListener('hashchange', render);
  addEventListener('sheetclose', () => app.model && render());
  addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.querySelector('.sheet-wrap') || e.metaKey || e.ctrlKey || e.altKey) return;
    const keys = { n: () => openCapture(), 1: () => go('hoy'), 2: () => go('calendario'), 3: () => go('proyectos'), 4: () => go('bandeja'), 5: () => go('revision') };
    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
  });
  if (DEMO) {
    const [{ demoEngine }, { DEMO: data }] = await Promise.all([import('./demo.js'), import('./demo-data.js')]);
    app.user = { email: 'Prototipo con una copia de tus datos' };
    start(await demoEngine(TABLES, data));
    return;
  }
  const data = await import('./data.js');
  const session = await data.currentSession();
  if (session) boot(data, session); else renderLogin(data);
}

if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('./sw.js').catch(() => {});

// ---------- actualizaciones de la app ----------
// Al volver a la app (o cada 10 min) comprueba si hay versión nueva publicada y, si no estás
// escribiendo nada, recarga sola. Los cambios sin subir están guardados en el dispositivo: no se pierden.
if (!DEMO) {
  let seen = null, lastCheck = 0;
  const check = async () => {
    if (Date.now() - lastCheck < 20000) return;
    lastCheck = Date.now();
    try {
      const r = await fetch('js/app.js', { method: 'HEAD', cache: 'no-store' });
      const tag = r.headers.get('etag') || r.headers.get('last-modified');
      if (!tag) return;
      if (seen && tag !== seen && !document.querySelector('.sheet-wrap')) location.reload();
      seen = tag;
    } catch {}
  };
  check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  addEventListener('pageshow', check);
  addEventListener('focus', check);
  setInterval(check, 10 * 60 * 1000);
}
main();
