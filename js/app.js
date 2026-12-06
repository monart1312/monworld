// MONWORLD · arranque, navegación, captura global y login.
import { h, toast, sheet, wordmark, globe, today, addDays, AREAS } from './ui.js';
import { makeModel } from './model.js';
import { renderHoy } from './views/hoy.js';
import { renderProyectos } from './views/proyectos.js';
import { renderYo } from './views/yo.js';

export const APP_BUILD = '0.1.1';
const TABLES = ['mw_tasks', 'mw_events', 'mw_projects', 'mw_milestones', 'mw_missions', 'mw_inbox', 'mw_settings'];
const TABS = [
  { id: 'hoy', label: 'Hoy', icon: '◐' },
  { id: 'proyectos', label: 'Proyectos', icon: '▦' },
  { id: 'yo', label: 'Yo', icon: '●' },
];
const VIEWS = { hoy: renderHoy, proyectos: renderProyectos, yo: renderYo };
const DEMO = new URLSearchParams(location.search).has('demo');

export const app = { model: null, user: null, state: { cal: 'dia', day: today(), project: null }, demo: DEMO };

// ---------- acciones comunes ----------
export async function toggleTask(t) {
  const done = !t.done;
  await app.model.engine.update('mw_tasks', t.id, { done, done_at: done ? new Date().toISOString() : null });
  if (done) {
    juice();
    toast('Hecho ✓', { action: 'Deshacer', onAction: () => app.model.engine.update('mw_tasks', t.id, { done: false, done_at: null }) });
  }
}

function juice() {
  document.body.classList.remove('juice');
  void document.body.offsetWidth;
  document.body.classList.add('juice');
  navigator.vibrate?.(12);
}

// ---------- captura "+" ----------
export function openCapture(preset = {}) {
  let area = preset.area || 'clientes', when = preset.date ?? today(), isIdea = false;
  const input = h('textarea', { class: 'cap-input', rows: 2, placeholder: '¿Qué tienes en la cabeza?', 'aria-label': 'Texto' });
  const time = h('input', { type: 'time', class: 'field', 'aria-label': 'Hora (opcional)' });
  const dateIn = h('input', { type: 'date', class: 'field', value: when || '', 'aria-label': 'Fecha' });
  const chips = (opts, get, set) => h('div', { class: 'chips' }, opts.map(([v, label]) =>
    h('button', { type: 'button', class: 'chip' + (get() === v ? ' on' : ''), 'aria-pressed': String(get() === v),
      onclick: (e) => { set(v); [...e.currentTarget.parentNode.children].forEach((c) => { c.classList.toggle('on', c === e.currentTarget); c.setAttribute('aria-pressed', String(c === e.currentTarget)); }); } }, label)));
  const taskFields = h('div', { class: 'cap-fields' },
    h('div', { class: 'cap-row' }, h('span', { class: 'lbl' }, 'Área'),
      chips(Object.entries(AREAS).map(([k, v]) => [k, v.label]), () => area, (v) => (area = v))),
    h('div', { class: 'cap-row' }, h('span', { class: 'lbl' }, 'Cuándo'),
      chips([[today(), 'Hoy'], [addDays(today(), 1), 'Mañana'], ['', 'Sin fecha']], () => when, (v) => { when = v; dateIn.value = v; })),
    h('div', { class: 'cap-row two' }, dateIn, time));
  const ideaToggle = h('label', { class: 'idea-toggle' },
    h('input', { type: 'checkbox', onchange: (e) => { isIdea = e.target.checked; taskFields.hidden = isIdea; } }),
    h('span', {}, '💡 Es una idea (va a la bandeja, no al plan)'));
  const save = async () => {
    const text = input.value.trim();
    if (!text) { input.focus(); return false; }
    const e = app.model.engine;
    if (isIdea) {
      await e.create('mw_inbox', { text, source: 'app', created_at: new Date().toISOString() });
      toast('Idea guardada en la bandeja');
    } else {
      await e.create('mw_tasks', { name: text, area, prio: 'media', due_date: dateIn.value || null, due_time: time.value || null, created_at: new Date().toISOString() });
      toast('Apuntado');
    }
  };
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { save().then((r) => r !== false && s.close()); } });
  const s = sheet('Capturar', h('div', { class: 'cap' }, input, ideaToggle, taskFields), {
    actions: [{ label: 'Guardar', kind: 'primary', run: save }],
  });
}

// ---------- shell ----------
function navItems(cls) {
  return TABS.map((t) => h('a', { class: cls + '-item', href: '#' + t.id, 'data-tab': t.id },
    h('span', { class: 'nav-ico', 'aria-hidden': 'true' }, t.icon), h('span', { class: 'nav-lbl' }, t.label)));
}

function buildShell() {
  const root = document.getElementById('app');
  root.replaceChildren(
    h('nav', { class: 'nav-side', 'aria-label': 'Principal' },
      h('a', { class: 'brand', href: '#hoy' }, wordmark()),
      h('a', { class: 'brand-mini', href: '#hoy', 'aria-label': 'MONWORLD' }, globe(30)),
      h('button', { class: 'btn primary cap-btn', onclick: () => openCapture(), 'aria-label': 'Capturar' },
        h('span', { 'aria-hidden': 'true' }, '+'), h('span', { class: 'nav-lbl' }, 'Capturar')),
      h('div', { class: 'nav-list' }, navItems('side')),
      h('div', { class: 'sync-pill', id: 'sync-pill', role: 'status' })),
    h('main', { id: 'main', tabindex: '-1' }),
    h('aside', { id: 'detail', class: 'detail', hidden: true }),
    h('button', { class: 'fab', onclick: () => openCapture(), 'aria-label': 'Capturar' }, '+'),
    h('nav', { class: 'nav-bottom', 'aria-label': 'Principal' }, navItems('bottom')),
  );
}

function currentTab() { const t = location.hash.slice(1); return VIEWS[t] ? t : 'hoy'; }

let raf = 0;
export function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const tab = currentTab();
    document.body.dataset.tab = tab;
    document.querySelectorAll('[data-tab]').forEach((a) => a.setAttribute('aria-current', a.dataset.tab === tab ? 'page' : 'false'));
    const main = document.getElementById('main');
    const y = main.scrollTop;
    main.replaceChildren(VIEWS[tab](app));
    main.scrollTop = y;
    renderSync();
    document.body.setAttribute('data-ready', '');
  });
}

function renderSync() {
  const e = app.model.engine, el = document.getElementById('sync-pill');
  if (!el) return;
  const map = { idle: ['ok', 'Sincronizado'], syncing: ['busy', 'Sincronizando…'], offline: ['off', 'Sin conexión · guardado aquí'], error: ['err', 'Reintentando…'] };
  const [cls, txt] = map[e.status] || map.idle;
  el.className = 'sync-pill ' + cls;
  el.textContent = txt + (e.pending() ? ` · ${e.pending()} pendiente${e.pending() > 1 ? 's' : ''}` : '');
}

function layoutMode() {
  const w = innerWidth;
  document.body.dataset.layout = w < 768 ? 'mobile' : w < 1024 ? 'rail' : 'wide';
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
      catch (e) { msg.textContent = 'Código incorrecto o caducado. Pide otro.'; }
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
  const engine = await data.startSync(session);
  start(engine);
}

function start(engine) {
  app.model = makeModel(engine);
  buildShell();
  engine.onChange(render);
  render();
}

// ---------- inicio ----------
async function main() {
  layoutMode();
  addEventListener('resize', layoutMode);
  addEventListener('hashchange', () => { app.state.project = null; render(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('.sheet-wrap')) {
      e.preventDefault(); openCapture();
    }
  });
  if (DEMO) {
    const { demoEngine } = await import('./demo.js');
    app.user = { email: 'demo@monworld' };
    start(await demoEngine(TABLES));
    return;
  }
  const data = await import('./data.js');
  const session = await data.currentSession();
  if (session) boot(data, session); else renderLogin(data);
}

if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('./sw.js').catch(() => {});
main();
