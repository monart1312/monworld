// BANDEJA y listas: Bandeja · Próximo · Cuando sea · Algún día · Registro (sistema Things).
import { h, icon, today, addDays, relDate, longDate, AREAS, parse, monthName } from '../ui.js';
import { app, go } from '../app.js';
import { taskRow, quickActions, emptyState } from './rows.js';
import { openCapture } from './capture.js';
import { localDay } from '../model.js';

export const LISTS = [
  ['inbox', 'Bandeja', 'inbox', ''], ['upcoming', 'Próximo', 'upcoming', 'proximo'], ['anytime', 'Cuando sea', 'anytime', 'cuando'],
  ['someday', 'Algún día', 'someday', 'algun'], ['logbook', 'Registro', 'logbook', 'registro'],
];
export const listRoute = (key) => 'bandeja' + (LISTS.find((l) => l[0] === key)[3] ? '/' + LISTS.find((l) => l[0] === key)[3] : '');

export function renderBandeja(sub = '') {
  const m = app.model;
  const cur = LISTS.find((l) => l[3] === sub) || LISTS[0];
  const counts = m.counts();
  const mobile = document.body.dataset.layout !== 'wide';
  return h('div', { class: 'view bandeja' },
    h('header', { class: 'view-head' },
      h('div', { class: 'min0' }, h('p', { class: 'eyebrow' }, DESC[cur[0]]), h('h1', { class: 'display' }, cur[1])),
      cur[0] !== 'logbook' && h('button', { class: 'btn primary sm', onclick: () => openCapture({ list: cur[0] === 'someday' ? 'someday' : cur[0] === 'anytime' ? 'anytime' : 'inbox' }) }, icon('plus', 16), 'Añadir')),
    mobile && h('div', { class: 'chips scroll-x', role: 'tablist' }, LISTS.map(([k, l, ic, r]) =>
      h('button', { role: 'tab', class: 'chip' + (k === cur[0] ? ' on' : ''), 'aria-selected': String(k === cur[0]), onclick: () => go('bandeja' + (r ? '/' + r : '')) },
        icon(ic, 16), l, counts[k] ? h('span', { class: 'chip-n' }, counts[k]) : null))),
    BODY[cur[0]](m));
}

const DESC = {
  inbox: 'Lo capturado, sin decidir', upcoming: 'Lo que tiene fecha', anytime: 'Pendiente, sin fecha',
  someday: 'Ideas y cosas aparcadas', logbook: 'Lo que ya hiciste',
};

const BODY = {
  inbox(m) {
    const items = m.list('inbox');
    if (!items.length) return emptyState('inbox', 'Bandeja vacía', 'Todo lo capturado tiene su sitio.');
    return h('div', {},
      h('p', { class: 'hint' }, 'Decide para cada una: ¿hoy, mañana, cuando sea, algún día o a un proyecto? Tócala para más opciones.'),
      h('ul', { class: 'tlist' }, items.map((t) => taskRow(t, { actions: (x) => [
        ...quickActions(x),
        h('button', { class: 'mini', title: 'Sin fecha', onclick: () => m.engine.update('mw_tasks', x.id, { list: null }) }, 'Cuando sea'),
        h('button', { class: 'mini', title: 'Algún día', onclick: () => m.engine.update('mw_tasks', x.id, { list: 'someday' }) }, '💡'),
      ] }))));
  },
  upcoming(m) {
    const ts = m.list('upcoming');
    const out = [];
    // Próximos 14 días, día a día (con las citas de ese día), luego por meses
    for (let i = 1; i <= 14; i++) {
      const d = addDays(today(), i);
      const dt = ts.filter((t) => t.due_date === d), ev = m.eventsOn(d).filter((e) => !e.fixed);
      if (!dt.length && !ev.length) continue;
      out.push(h('section', { class: 'day-group' },
        h('h3', { class: 'day-h' }, h('b', {}, parse(d).getDate()), h('span', {}, relDate(d) === 'Mañana' ? 'Mañana' : longDate(d).replace(/ de .*/, ''))),
        ev.length ? h('ul', { class: 'ev-list' }, ev.map((e) => h('li', { class: 'evline', style: { '--area': AREAS[e.area]?.color } }, h('span', { class: 'evline-time' }, e.time || 'Todo el día'), e.name))) : null,
        dt.length ? h('ul', { class: 'tlist' }, dt.map((t) => taskRow(t, { showDate: false }))) : null));
    }
    const later = ts.filter((t) => t.due_date > addDays(today(), 14));
    const byMonth = {};
    for (const t of later) (byMonth[t.due_date.slice(0, 7)] ||= []).push(t);
    for (const [k, list] of Object.entries(byMonth)) {
      const [y, mo] = k.split('-').map(Number);
      out.push(h('section', { class: 'day-group' }, h('h3', { class: 'day-h month' }, monthName(mo - 1), ' ', y), h('ul', { class: 'tlist' }, list.map((t) => taskRow(t)))));
    }
    return out.length ? h('div', {}, out) : emptyState('upcoming', 'Nada programado', 'Lo que tenga fecha futura aparecerá aquí.');
  },
  anytime(m) {
    const ts = m.list('anytime');
    if (!ts.length) return emptyState('anytime', 'Nada pendiente sin fecha');
    const started = ts.filter((t) => t.started);
    const groups = {};
    for (const t of ts.filter((x) => !x.started)) (groups[t.project_id || ''] ||= []).push(t);
    return h('div', {},
      started.length ? h('section', { class: 'day-group' }, h('h3', { class: 'day-h' }, icon('play', 14), 'En marcha'), h('ul', { class: 'tlist' }, started.map((t) => taskRow(t)))) : null,
      Object.entries(groups).sort(([a], [b]) => (a ? 0 : 1) - (b ? 0 : 1)).map(([pid, list]) => {
        const p = pid && m.project(pid);
        return h('section', { class: 'day-group' },
          h('h3', { class: 'day-h' }, p ? h('button', { class: 'linkish', style: { '--area': AREAS[p.area]?.color }, onclick: () => go('proyecto/' + p.id) }, h('i', { class: 'adot' }), p.name) : 'Sueltas'),
          h('ul', { class: 'tlist' }, list.map((t) => taskRow(t, { showProject: false, actions: quickActions }))));
      }));
  },
  someday(m) {
    const ts = m.list('someday');
    const ideas = ts.filter((t) => t.idea || /^💡/.test(t.name));
    const parked = ts.filter((t) => !ideas.includes(t));
    return h('div', {},
      h('div', { class: 'note-card' }, icon('someday', 18), h('p', {}, 'Nada de aquí entra en tu plan hasta que lo decidas tú. El tutor las comenta contigo en la revisión del viernes.')),
      ideas.length ? h('section', { class: 'day-group' }, h('h3', { class: 'day-h' }, '💡 Ideas por hablar'), h('ul', { class: 'tlist' }, ideas.map((t) => taskRow(t)))) : null,
      parked.length ? h('section', { class: 'day-group' }, h('h3', { class: 'day-h' }, 'Aparcado'), h('ul', { class: 'tlist' }, parked.map((t) => taskRow(t)))) : null,
      !ts.length && emptyState('someday', 'Sin ideas aparcadas'));
  },
  logbook(m) {
    const ts = m.list('logbook').slice(0, 120);
    if (!ts.length) return emptyState('logbook', 'Aún no hay nada hecho');
    const groups = {};
    for (const t of ts) (groups[t.done_at ? localDay(t.done_at) : 'antes'] ||= []).push(t);
    return h('div', {}, Object.entries(groups).map(([d, list]) =>
      h('section', { class: 'day-group' }, h('h3', { class: 'day-h' }, d === 'antes' ? 'Antes' : relDate(d), h('span', { class: 'count' }, list.length)),
        h('ul', { class: 'tlist' }, list.map((t) => taskRow(t, { showDate: false }))))));
  },
};
