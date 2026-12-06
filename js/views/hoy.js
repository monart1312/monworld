// Pestaña HOY: tarjeta AHORA + calendario Día / Semana / Mes.
import { h, today, addDays, longDate, dayShort, parse, iso, mondayOf, monthName, AREAS, toMin, nowHM, fromMin } from '../ui.js';
import { toggleTask, openCapture, render } from '../app.js';

const skip = new Set();

export function renderHoy(app) {
  const m = app.model, st = app.state;
  return h('div', { class: 'view hoy' },
    h('header', { class: 'view-head' },
      h('div', { class: 'min0' },
        h('p', { class: 'eyebrow' }, longDate(today())),
        h('h1', { class: 'display' }, greeting())),
    ),
    ahoraCard(m),
    h('section', { class: 'cal' },
      h('div', { class: 'cal-bar' },
        seg([['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']], st.cal, (v) => { st.cal = v; render(); }),
        h('div', { class: 'cal-nav' },
          h('button', { class: 'icon-btn', 'aria-label': 'Anterior', onclick: () => move(st, -1) }, '‹'),
          h('button', { class: 'btn ghost sm', onclick: () => { st.day = today(); render(); } }, 'Hoy'),
          h('button', { class: 'icon-btn', 'aria-label': 'Siguiente', onclick: () => move(st, 1) }, '›'))),
      st.cal === 'dia' ? dayView(m, st.day) : st.cal === 'semana' ? weekView(m, st) : monthView(m, st)),
    overdueBlock(m),
  );
}

function greeting() {
  const hr = new Date().getHours();
  return hr < 6 ? 'Noche larga' : hr < 13 ? 'Buenos días' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
}

function move(st, dir) {
  st.day = st.cal === 'dia' ? addDays(st.day, dir) : st.cal === 'semana' ? addDays(st.day, 7 * dir)
    : (() => { const d = parse(st.day); d.setDate(1); d.setMonth(d.getMonth() + dir); return iso(d); })();
  render();
}

function seg(opts, cur, on) {
  return h('div', { class: 'seg', role: 'tablist' }, opts.map(([v, l]) =>
    h('button', { role: 'tab', class: 'seg-btn' + (cur === v ? ' on' : ''), 'aria-selected': String(cur === v), onclick: () => on(v) }, l)));
}

// ---------- AHORA ----------
function ahoraCard(m) {
  const pick = m.ahora(skip);
  if (!pick) {
    return h('section', { class: 'ahora empty' },
      h('p', { class: 'eyebrow' }, 'Ahora'),
      h('p', { class: 'ahora-title' }, 'Nada pendiente para hoy.'),
      h('button', { class: 'btn ghost', onclick: () => openCapture() }, '+ Apuntar algo'));
  }
  const t = pick.task, p = t.project_id && m.project(t.project_id);
  return h('section', { class: 'ahora', style: { '--area': AREAS[t.area]?.color || 'var(--acid)' } },
    h('p', { class: 'eyebrow' }, 'Ahora · ', pick.why),
    h('p', { class: 'ahora-title' }, t.name),
    p && h('p', { class: 'muted' }, '▦ ', p.name),
    h('div', { class: 'ahora-actions' },
      h('button', { class: 'btn primary', onclick: () => { skip.clear(); toggleTask(t); } }, '✓ Hecho'),
      h('button', { class: 'btn ghost', onclick: () => { skip.add(t.id); render(); } }, 'Otra →')));
}

// ---------- DÍA: agenda con eventos fijos y bloques de tareas ----------
function dayView(m, day) {
  const evs = m.eventsOn(day).map((e) => ({ kind: 'ev', t: e.time, item: e }));
  const tasks = m.tasksOn(day);
  const timed = tasks.filter((t) => t.due_time).map((t) => ({ kind: 'task', t: t.due_time, item: t }));
  const loose = tasks.filter((t) => !t.due_time);
  const items = [...evs, ...timed].sort((a, b) => (a.t || '00:00').localeCompare(b.t || '00:00'));
  const isToday = day === today(), now = toMin(nowHM());
  let nowPlaced = !isToday;
  const rows = [];
  for (const it of items) {
    if (!nowPlaced && it.t && toMin(it.t) > now) { rows.push(nowLine()); nowPlaced = true; }
    rows.push(it.kind === 'ev' ? eventRow(it.item) : taskRow(it.item, true));
  }
  if (!nowPlaced) rows.push(nowLine());
  return h('div', { class: 'day' },
    !isToday && h('p', { class: 'day-title' }, longDate(day)),
    items.length ? h('ol', { class: 'agenda' }, rows) : h('p', { class: 'muted pad' }, 'Sin eventos ni bloques con hora.'),
    h('div', { class: 'loose' },
      h('div', { class: 'row-head' }, h('h3', {}, 'Sin hora'), h('button', { class: 'btn ghost sm', onclick: () => openCapture({ date: day }) }, '+ Añadir')),
      loose.length ? h('ul', { class: 'tasks' }, loose.map((t) => taskRow(t))) : h('p', { class: 'muted' }, 'Nada suelto.')));
}

function nowLine() {
  return h('li', { class: 'now-line', 'aria-label': 'Ahora' }, h('span', {}, nowHM()));
}

function eventRow(e) {
  return h('li', { class: 'ag-row ev', style: { '--area': AREAS[e.area]?.color || 'var(--sky)' } },
    h('span', { class: 'ag-time' }, e.time || 'Todo el día'),
    h('div', { class: 'ag-body' }, h('span', { class: 'ag-name' }, e.name), h('span', { class: 'tag' }, '📌 Fijo')));
}

export function taskRow(t, withTime = false) {
  const end = t.due_time && t.estimate_min ? fromMin(toMin(t.due_time) + t.estimate_min) : null;
  return h(withTime ? 'li' : 'li', { class: 'ag-row task' + (t.done ? ' done' : ''), style: { '--area': AREAS[t.area]?.color || 'var(--acid)' } },
    withTime && h('span', { class: 'ag-time' }, t.due_time, end && h('small', {}, '–', end)),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: !!t.done, 'aria-label': 'Hecho: ' + t.name, onchange: () => toggleTask(t) }),
      h('span', { class: 'box', 'aria-hidden': 'true' })),
    h('div', { class: 'ag-body' }, h('span', { class: 'ag-name' }, t.name),
      t.prio === 'alta' && h('span', { class: 'tag hot' }, 'Prioridad')));
}

// ---------- SEMANA ----------
function weekView(m, st) {
  const mon = mondayOf(st.day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  return h('div', { class: 'week' }, days.map((d) => {
    const evs = m.eventsOn(d), tasks = m.tasksOn(d);
    const done = tasks.filter((t) => t.done).length;
    return h('button', { class: 'wk-day' + (d === today() ? ' is-today' : ''), onclick: () => { st.day = d; st.cal = 'dia'; render(); } },
      h('span', { class: 'wk-head' }, h('b', {}, dayShort(d)), ' ', parse(d).getDate(),
        tasks.length ? h('span', { class: 'wk-count' }, `${done}/${tasks.length}`) : null),
      h('span', { class: 'wk-items' },
        evs.slice(0, 3).map((e) => h('span', { class: 'wk-item ev', style: { '--area': AREAS[e.area]?.color } }, e.time ? e.time + ' ' : '', e.name)),
        tasks.filter((t) => !t.done).slice(0, 4).map((t) => h('span', { class: 'wk-item', style: { '--area': AREAS[t.area]?.color } }, t.due_time ? t.due_time + ' ' : '', t.name)),
        evs.length + tasks.length > 7 ? h('span', { class: 'muted' }, '+ más') : null));
  }));
}

// ---------- MES ----------
function monthView(m, st) {
  const d0 = parse(st.day); d0.setDate(1);
  const first = mondayOf(iso(d0)), month = d0.getMonth();
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  return h('div', { class: 'month' },
    h('p', { class: 'day-title' }, monthName(month), ' ', d0.getFullYear()),
    h('div', { class: 'mo-grid' },
      ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => h('span', { class: 'mo-dow', 'aria-hidden': 'true' }, x)),
      cells.map((d) => {
        const n = m.eventsOn(d).length + m.tasksOn(d).filter((t) => !t.done).length;
        const out = parse(d).getMonth() !== month;
        return h('button', { class: 'mo-cell' + (out ? ' out' : '') + (d === today() ? ' is-today' : ''), 'aria-label': `${d}: ${n} cosas`,
          onclick: () => { st.day = d; st.cal = 'dia'; render(); } },
          h('span', {}, parse(d).getDate()), n ? h('i', { class: 'dots' }, '•'.repeat(Math.min(n, 3))) : null);
      })));
}

function overdueBlock(m) {
  const od = m.overdue();
  if (!od.length) return null;
  return h('section', { class: 'overdue' },
    h('div', { class: 'row-head' }, h('h3', {}, 'Atrasadas'), h('span', { class: 'muted' }, od.length)),
    h('ul', { class: 'tasks' }, od.slice(0, 8).map((t) => taskRow(t))));
}
