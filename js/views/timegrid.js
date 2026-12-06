// Rejilla horaria compartida (Hoy, Día, 3 días, Semana): bloques por minutos, carriles, línea de ahora,
// clic en hueco = capturar a esa hora, arrastrar tareas para darles hora (ordenador).
import { h, icon, today, toMin, fromMin, nowHM, dayShort, parse, AREAS } from '../ui.js';
import { layoutLanes, DEFAULT_TASK_MIN } from '../logic.js';
import { app, toggleTask } from '../app.js';
import { openTask, openEvent } from './task.js';
import { openCapture } from './capture.js';

const SNAP = 15;

export function timeGrid(days, { hourPx = 56, startHour = 7, endHour = 24, showHeader = days.length > 1 } = {}) {
  const m = app.model;
  // Ampliar el rango si hay algo antes/después
  let sH = startHour, eH = endHour;
  for (const d of days) {
    for (const e of m.eventsOn(d)) if (e.time) sH = Math.min(sH, Math.floor(toMin(e.time) / 60));
    for (const t of m.tasksOn(d)) if (t.due_time) sH = Math.min(sH, Math.floor(toMin(t.due_time) / 60));
  }
  const total = (eH - sH) * 60;
  const y = (min) => ((min - sH * 60) / 60) * hourPx;

  const cols = days.map((d) => dayColumn(d));
  const allDay = days.map((d) => {
    const evs = m.eventsOn(d).filter((e) => !e.time);
    return h('div', { class: 'tg-allday-cell' }, evs.map((e) => h('button', { class: 'pill ev', style: { '--area': AREAS[e.area]?.color }, onclick: () => openEvent(e.id) }, h('span', { class: 'pill-t' }, e.name))));
  });
  const hasAllDay = allDay.some((c) => c.children.length);

  const grid = h('div', { class: 'tg', style: { '--cols': days.length, '--hour': hourPx + 'px' } },
    showHeader && h('div', { class: 'tg-head' }, h('div', { class: 'tg-gutter' }),
      days.map((d) => h('div', { class: 'tg-day-h' + (d === today() ? ' is-today' : '') },
        h('span', { class: 'tg-dow' }, dayShort(d)), h('b', { class: 'tg-num' }, parse(d).getDate())))),
    hasAllDay && h('div', { class: 'tg-allday' }, h('div', { class: 'tg-gutter lbl' }, 'Todo el día'), allDay),
    h('div', { class: 'tg-body' },
      h('div', { class: 'tg-gutter' }, Array.from({ length: eH - sH }, (_, i) =>
        h('span', { class: 'tg-hour', style: { top: i * hourPx + 'px' } }, String(sH + i).padStart(2, '0') + ':00'))),
      h('div', { class: 'tg-cols', style: { height: (total / 60) * hourPx + 'px' } }, cols)));
  return grid;

  function dayColumn(d) {
    const items = [];
    for (const e of m.eventsOn(d)) if (e.time) {
      const s = toMin(e.time); items.push({ id: 'e:' + e.id, start: s, end: s + Math.max(e.duration_min || 60, 15), ev: e });
    }
    for (const t of m.tasksOn(d)) if (t.due_time) {
      const s = toMin(t.due_time); items.push({ id: 't:' + t.id, start: s, end: s + Math.max(t.estimate_min || DEFAULT_TASK_MIN, 15), task: t });
    }
    const col = h('div', { class: 'tg-col' + (d === today() ? ' is-today' : ''), 'data-day': d,
      onclick: (ev) => { if (ev.target !== col) return; openCapture({ date: d, time: slotAt(ev) }); },
      ondragover: (ev) => { ev.preventDefault(); col.classList.add('drop'); showGhost(col, ev); },
      ondragleave: () => { col.classList.remove('drop'); col.querySelector('.tg-ghost')?.remove(); },
      ondrop: async (ev) => {
        ev.preventDefault(); col.classList.remove('drop'); col.querySelector('.tg-ghost')?.remove();
        const id = ev.dataTransfer.getData('text/task'); if (!id) return;
        await m.engine.update('mw_tasks', id, { due_date: d, due_time: slotAt(ev, Number(ev.dataTransfer.getData('text/offset') || 0)), list: null });
      } },
    Array.from({ length: eH - sH }, (_, i) => h('i', { class: 'tg-line', style: { top: i * hourPx + 'px' } })));

    for (const it of layoutLanes(items)) {
      const top = y(it.start), height = Math.max(y(it.end) - top - 2, 22);
      const style = { top: top + 'px', height: height + 'px', left: `calc(${(it.lane / it.lanes) * 100}% + 2px)`, width: `calc(${100 / it.lanes}% - 4px)` };
      const short = height < 40;
      if (it.ev) {
        const e = it.ev;
        col.append(h('button', { class: 'blk ev' + (short ? ' short' : '') + (e.fixed ? ' fixed' : ''), style: { ...style, '--area': AREAS[e.area]?.color || 'var(--sky)' }, onclick: () => openEvent(e.id), title: e.name },
          h('span', { class: 'blk-t' }, e.name), !short && h('span', { class: 'blk-time' }, e.time, '–', fromMin(it.end))));
      } else {
        const t = it.task;
        const el = h('div', { class: 'blk task' + (t.done ? ' done' : '') + (short ? ' short' : ''), style: { ...style, '--area': AREAS[t.area]?.color || 'var(--acid)' },
          draggable: 'true', role: 'button', tabindex: '0', title: t.name,
          ondragstart: (ev) => { ev.dataTransfer.setData('text/task', t.id); ev.dataTransfer.setData('text/offset', String(ev.offsetY || 0)); ev.dataTransfer.effectAllowed = 'move'; },
          onclick: (ev) => { if (ev.target.closest('.blk-check')) return; openTask(t.id); },
          onkeydown: (ev) => { if (ev.key === 'Enter') openTask(t.id); } },
          h('button', { class: 'blk-check', 'aria-label': (t.done ? 'Desmarcar ' : 'Hecho: ') + t.name, onclick: () => toggleTask(t) }, t.done ? icon('dot', 12) : null),
          h('span', { class: 'blk-body' }, h('span', { class: 'blk-t' }, t.name), !short && h('span', { class: 'blk-time' }, t.due_time, '–', fromMin(it.end))));
        col.append(el);
      }
    }
    if (d === today()) {
      const n = toMin(nowHM());
      if (n >= sH * 60 && n <= eH * 60) col.append(h('i', { class: 'tg-now', style: { top: y(n) + 'px' } }));
    }
    return col;
  }

  function slotAt(ev, offset = 0) {
    const r = ev.currentTarget.getBoundingClientRect();
    const min = sH * 60 + ((ev.clientY - r.top - offset) / hourPx) * 60;
    return fromMin(Math.max(sH * 60, Math.min(eH * 60 - SNAP, Math.round(min / SNAP) * SNAP)));
  }
  function showGhost(col, ev) {
    let g = col.querySelector('.tg-ghost');
    if (!g) { g = h('i', { class: 'tg-ghost' }); col.append(g); }
    const t = slotAt(ev);
    g.style.top = y(toMin(t)) + 'px'; g.textContent = t;
  }
}

// Lista arrastrable de tareas sin hora (para planificar en el ordenador)
export function draggableTask(t) {
  return h('div', { class: 'dtask', draggable: 'true', style: { '--area': AREAS[t.area]?.color },
    ondragstart: (ev) => { ev.dataTransfer.setData('text/task', t.id); ev.dataTransfer.effectAllowed = 'move'; },
    onclick: () => openTask(t.id) },
    icon('drag', 14), h('span', { class: 'dtask-t' }, t.name), t.estimate_min ? h('span', { class: 'dtask-m' }, t.estimate_min + "'") : null);
}
