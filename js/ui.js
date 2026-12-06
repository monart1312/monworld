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
export function sheet(title, body, { actions = [], onClose, drawer = false } = {}) {
  const prevFocus = document.activeElement;
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); prevFocus?.focus?.(); dispatchEvent(new Event('sheetclose')); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const wrap = h('div', { class: 'sheet-wrap' + (drawer ? ' drawer' : ''), onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
      h('header', { class: 'sheet-head' },
        h('h2', {}, title),
        h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: close }, icon('close', 20))),
      h('div', { class: 'sheet-body' }, body),
      actions.length ? h('footer', { class: 'sheet-foot' }, actions.map((a) =>
        h('button', { class: 'btn ' + (a.kind || ''), onclick: async () => { if ((await a.run()) !== false) close(); } }, a.label))) : null));
  document.addEventListener('keydown', onKey);
  document.getElementById('modals').append(wrap);
  requestAnimationFrame(() => wrap.querySelector('.cap-input, [data-autofocus]')?.focus());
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

// ---------- iconos (SVG propios: se ven igual en todos los dispositivos) ----------
const ICONS = {
  hoy: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  proj: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 13.5v7M13.5 17h7"/>',
  inbox: '<path d="M3.5 13.5 6 5h12l2.5 8.5v5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><path d="M3.5 13.5H8.5l1.2 2.5h4.6l1.2-2.5h5"/>',
  upcoming: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h3M8 17h6"/>',
  anytime: '<path d="M4 7h16M4 12h16M4 17h10"/>',
  someday: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  logbook: '<path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="m9 11 2 2 4-4"/>',
  review: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>',
  note: '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M9 11h6M9 14.5h6M9 18h3"/>',
  checklist: '<path d="m4 7 1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M11 7.5h9M11 13.5h9M11 19.5h9"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13.5h9l1-13.5"/>',
  dot: '<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  fire: '<path d="M12 21.5c4 0 6.5-2.6 6.5-6.2 0-4.6-4-6.3-4.6-11.3-2.6 1.6-4.4 4.6-4.1 7.4-1.2-.6-1.9-1.8-2-3C6.3 10 5.5 12.4 5.5 15.3c0 3.6 2.5 6.2 6.5 6.2z"/>',
  tutor: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/><path d="m16.5 3 1.5-1.5M7.5 3 6 1.5"/>',
  drag: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  more: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
};
export function icon(name, size = 20) {
  const s = document.createElement('span');
  s.className = 'ic'; s.setAttribute('aria-hidden', 'true');
  s.style.width = s.style.height = size + 'px';
  s.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return s;
}

export const fmtMin = (m) => { if (!m) return '0 min'; const hh = Math.floor(m / 60), mm = m % 60; return hh ? (mm ? `${hh} h ${mm}` : `${hh} h`) : `${mm} min`; };
export const shortDate = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
export function relDate(s, ref = today()) {
  const diff = Math.round((parse(s) - parse(ref)) / 86400000);
  if (diff === 0) return 'Hoy'; if (diff === 1) return 'Mañana'; if (diff === -1) return 'Ayer';
  if (diff > 1 && diff < 7) return dayName(s).replace(/^./, (c) => c.toUpperCase());
  if (diff < 0) return `Hace ${-diff} días`;
  return shortDate(s);
}
