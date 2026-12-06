// CALENDARIO: Día · 3 días · Semana · Mes. Mes con pastillas (ordenador) o puntos + agenda del día (móvil).
import { h, icon, today, addDays, parse, iso, mondayOf, monthName, dayShort, longDate, AREAS, relDate, sheet } from '../ui.js';
import { app, render } from '../app.js';
import { timeGrid, draggableTask } from './timegrid.js';
import { taskRow } from './rows.js';
import { openEvent } from './task.js';
import { openCapture } from './capture.js';

const VIEWS = [['dia', 'Día'], ['3d', '3 días'], ['semana', 'Semana'], ['mes', 'Mes']];
const PILLS = 4;

export function renderCalendario() {
  const st = app.state, m = app.model;
  const layout = document.body.dataset.layout;
  if (!st.calView) st.calView = layout === 'mobile' ? '3d' : 'semana';
  if (!st.calDay) st.calDay = today();
  const v = st.calView, d = st.calDay;

  const days = v === 'dia' ? [d] : v === '3d' ? [d, addDays(d, 1), addDays(d, 2)] : v === 'semana' ? Array.from({ length: 7 }, (_, i) => addDays(mondayOf(d), i)) : null;
  const title = v === 'mes' ? `${monthName(parse(d).getMonth())} ${parse(d).getFullYear()}`
    : v === 'dia' ? longDate(d) : `${parse(days[0]).getDate()} ${monthName(parse(days[0]).getMonth()).slice(0, 3)} – ${parse(days.at(-1)).getDate()} ${monthName(parse(days.at(-1)).getMonth()).slice(0, 3)}`;

  const step = (dir) => {
    st.calDay = v === 'dia' ? addDays(d, dir) : v === '3d' ? addDays(d, 3 * dir) : v === 'semana' ? addDays(d, 7 * dir)
      : (() => { const x = parse(d); x.setDate(1); x.setMonth(x.getMonth() + dir); return iso(x); })();
    render();
  };

  const toolbar = h('div', { class: 'cal-toolbar' },
    h('h1', { class: 'display sm cal-title' }, title),
    h('div', { class: 'cal-nav' },
      h('button', { class: 'icon-btn', 'aria-label': 'Anterior', onclick: () => step(-1) }, icon('left')),
      h('button', { class: 'btn ghost sm', onclick: () => { st.calDay = today(); render(); } }, 'Hoy'),
      h('button', { class: 'icon-btn', 'aria-label': 'Siguiente', onclick: () => step(1) }, icon('right'))),
    h('div', { class: 'seg', role: 'tablist' }, VIEWS.filter(([k]) => !(layout === 'mobile' && k === 'semana')).map(([k, l]) =>
      h('button', { role: 'tab', class: 'seg-btn' + (v === k ? ' on' : ''), 'aria-selected': String(v === k), onclick: () => { st.calView = k; render(); } }, l))),
    h('button', { class: 'btn primary sm', onclick: () => openCapture({ date: v === 'mes' ? (st.calSel || d) : d, kind: 'event', title: 'Nueva cita' }) }, icon('plus', 16), 'Cita'));

  if (v === 'mes') return h('div', { class: 'view cal-view wide' }, toolbar, layout === 'mobile' ? monthMobile(m, st) : monthDesktop(m, st));

  const planPanel = layout !== 'mobile' && v !== 'dia' ? toPlan(m, days) : null;
  return h('div', { class: 'view cal-view wide' }, toolbar,
    h('div', { class: 'cal-body' + (planPanel ? ' with-side' : '') },
      h('div', { class: 'card tg-card' }, timeGrid(days, { hourPx: layout === 'mobile' ? 52 : 48 })),
      planPanel));
}

// Panel "Por planificar": tareas sin hora de estos días + en marcha → arrastrar a la rejilla
function toPlan(m, days) {
  const set = new Set(days);
  const dayLoose = m.tasks().filter((t) => !t.done && !t.due_time && t.due_date && (set.has(t.due_date) || t.due_date < today()));
  const started = m.list('anytime').filter((t) => t.started);
  return h('aside', { class: 'card plan-side' },
    h('h3', {}, 'Por planificar'),
    h('p', { class: 'hint' }, 'Arrastra una tarea a la rejilla para darle día y hora.'),
    dayLoose.length ? h('div', {}, h('p', { class: 'sec' }, 'Con fecha, sin hora'), h('ul', { class: 'tlist' }, dayLoose.map((t) => h('li', {}, draggableTask(t))))) : null,
    started.length ? h('div', {}, h('p', { class: 'sec' }, 'En marcha'), h('ul', { class: 'tlist' }, started.map((t) => h('li', {}, draggableTask(t))))) : null,
    !dayLoose.length && !started.length && h('p', { class: 'muted' }, 'Nada pendiente de hora.'));
}

function monthCells(d) {
  const first = parse(d); first.setDate(1);
  const start = mondayOf(iso(first));
  const n = Math.ceil(((first.getDay() + 6) % 7 + new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7) * 7;
  return { month: first.getMonth(), cells: Array.from({ length: n }, (_, i) => addDays(start, i)) };
}

function itemsOn(m, day) {
  const evs = m.eventsOn(day).filter((e) => !e.fixed).map((e) => ({ kind: 'ev', id: e.id, name: e.name, time: e.time, area: e.area, multi: !!e.end_date }));
  const ts = m.tasksOn(day).map((t) => ({ kind: 'task', id: t.id, name: t.name, time: t.due_time, area: t.area, done: t.done }));
  return [...evs.filter((x) => !x.time), ...[...evs.filter((x) => x.time), ...ts].sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))];
}

function pill(x) {
  return h('button', { class: 'pill ' + x.kind + (x.done ? ' done' : '') + (x.time ? '' : ' allday'), style: { '--area': AREAS[x.area]?.color || 'var(--sky)' },
    onclick: (ev) => { ev.stopPropagation(); x.kind === 'ev' ? openEvent(x.id) : import('./task.js').then((mod) => mod.openTask(x.id)); }, title: (x.time ? x.time + ' ' : '') + x.name },
    x.time && h('span', { class: 'pill-time' }, x.time), h('span', { class: 'pill-t' }, x.name));
}

function monthDesktop(m, st) {
  const { month, cells } = monthCells(st.calDay);
  return h('div', { class: 'card mo-card' },
    h('div', { class: 'mo-head' }, ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((x) => h('span', {}, x))),
    h('div', { class: 'mo-grid', style: { '--rows': cells.length / 7 } }, cells.map((day) => {
      const items = itemsOn(m, day), extra = items.length - PILLS;
      return h('div', { class: 'mo-cell' + (parse(day).getMonth() !== month ? ' out' : '') + (day === today() ? ' is-today' : '') + (day < today() ? ' past' : ''),
        onclick: (ev) => { if (ev.target.closest('.pill,.mo-more,.mo-num')) return; openCapture({ date: day }); } },
        h('button', { class: 'mo-num', 'aria-label': 'Ver ' + longDate(day), onclick: () => { st.calDay = day; st.calView = 'dia'; render(); } }, parse(day).getDate()),
        h('div', { class: 'mo-pills' }, items.slice(0, extra > 0 ? PILLS - 1 : PILLS).map(pill),
          extra > 0 && h('button', { class: 'mo-more', onclick: () => dayPopover(m, day) }, `+${extra + 1} más`)));
    })));
}

function monthMobile(m, st) {
  const { month, cells } = monthCells(st.calDay);
  const sel = st.calSel && cells.includes(st.calSel) ? st.calSel : (cells.includes(today()) ? today() : st.calDay);
  const items = itemsOn(m, sel);
  return h('div', { class: 'mo-mobile' },
    h('div', { class: 'card' },
      h('div', { class: 'mo-head' }, ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => h('span', {}, x))),
      h('div', { class: 'mo-grid m' }, cells.map((day) => {
        const its = itemsOn(m, day);
        const areas = [...new Set(its.map((x) => x.area))].slice(0, 3);
        return h('button', { class: 'mo-cell m' + (parse(day).getMonth() !== month ? ' out' : '') + (day === today() ? ' is-today' : '') + (day === sel ? ' sel' : ''),
          'aria-label': `${longDate(day)}: ${its.length} cosas`, onclick: () => { st.calSel = day; render(); } },
          h('span', { class: 'mo-n' }, parse(day).getDate()),
          h('span', { class: 'mo-dots' }, areas.map((a) => h('i', { style: { background: AREAS[a]?.color } }))));
      }))),
    h('section', { class: 'card' },
      h('div', { class: 'row-head' }, h('h3', {}, relDate(sel) === 'Hoy' ? 'Hoy' : longDate(sel)),
        h('button', { class: 'btn ghost sm', onclick: () => openCapture({ date: sel }) }, icon('plus', 16), 'Añadir')),
      items.length ? h('ul', { class: 'agenda-list' }, items.map((x) => agendaItem(m, x))) : h('p', { class: 'muted' }, 'Día libre.')));
}

function agendaItem(m, x) {
  if (x.kind === 'task') return taskRow(m.task(x.id), { showDate: false });
  return h('li', { class: 'arow', style: { '--area': AREAS[x.area]?.color } },
    h('span', { class: 'arow-time' }, x.time || 'Todo el día'),
    h('button', { class: 'arow-main', onclick: () => openEvent(x.id) }, x.name));
}

function dayPopover(m, day) {
  const items = itemsOn(m, day);
  sheet(longDate(day), h('ul', { class: 'agenda-list' }, items.map((x) => agendaItem(m, x))));
}
