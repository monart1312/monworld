// Utilidades de interfaz: DOM, fechas, modales propios (nunca alert/confirm), avisos.

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) if (sv != null) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}

// ---------- fechas (siempre hora local) ----------
export const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const today = () => iso(new Date());
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const mondayOf = (s) => { const d = parse(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); };
const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const dayName = (s) => DAYS[parse(s).getDay()];
export const dayShort = (s) => DAYS[parse(s).getDay()].slice(0, 3);
export const monthName = (m) => MONTHS[m];
export const longDate = (s) => { const d = parse(s); return `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
export const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
export const toMin = (hm) => { if (!hm) return null; const [a, b] = hm.split(':').map(Number); return a * 60 + (b || 0); };
export const fromMin = (m) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

export const AREAS = {
  clientes: { label: 'Clientes', color: 'var(--coral)' },
  monart: { label: 'MONART', color: 'var(--acid)' },
  vida: { label: 'Vida', color: 'var(--sky)' },
};

// ---------- avisos ----------
export function toast(msg, { action, onAction, ms = 3500 } = {}) {
  const host = document.getElementById('toasts');
  const el = h('div', { class: 'toast', role: 'status' }, h('span', {}, msg),
    action && h('button', { class: 'toast-act', onclick: () => { onAction && onAction(); el.remove(); } }, action));
  host.append(el);
  setTimeout(() => el.remove(), ms);
}

// ---------- hoja/modal propio ----------
export function sheet(title, body, { actions = [], onClose } = {}) {
  const prevFocus = document.activeElement;
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); prevFocus?.focus?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
      h('header', { class: 'sheet-head' },
        h('h2', {}, title),
        h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, '✕')),
      h('div', { class: 'sheet-body' }, body),
      actions.length ? h('footer', { class: 'sheet-foot' }, actions.map((a) =>
        h('button', { class: 'btn ' + (a.kind || ''), onclick: async () => { if ((await a.run()) !== false) close(); } }, a.label))) : null));
  document.addEventListener('keydown', onKey);
  document.getElementById('modals').append(wrap);
  requestAnimationFrame(() => wrap.querySelector('input,textarea,select')?.focus());
  return { close, el: wrap };
}

export function ask(title, text, okLabel = 'Sí', danger = false) {
  return new Promise((res) => {
    let answered = false;
    sheet(title, h('p', { class: 'muted' }, text), {
      actions: [
        { label: 'Cancelar', run: () => { answered = true; res(false); } },
        { label: okLabel, kind: danger ? 'danger' : 'primary', run: () => { answered = true; res(true); } },
      ],
      onClose: () => { if (!answered) res(false); },
    });
  });
}

// ---------- logo: globo animado ----------
export function globe(size = 28, cls = '') {
  const s = h('span', { class: 'globe ' + cls, 'aria-hidden': 'true', style: { width: size + 'px', height: size + 'px' } });
  s.innerHTML = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="7">
    <circle cx="50" cy="50" r="44"/>
    <path d="M6 50h88M14 27h72M14 73h72"/>
    <g class="globe-spin"><ellipse cx="50" cy="50" rx="22" ry="44"/><path d="M50 6v88"/></g></svg>`;
  return s;
}

export function wordmark() {
  return h('span', { class: 'wordmark', 'aria-label': 'MONWORLD' }, 'M', globe(0, 'in-word'), 'NWORLD');
}
