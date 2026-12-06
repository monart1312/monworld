// Fila de tarea reutilizable (listas, proyectos, bandeja).
import { h, icon, relDate, today, AREAS, fmtMin } from '../ui.js';
import { app, toggleTask } from '../app.js';
import { openTask } from './task.js';

export function taskRow(t, { showDate = true, showProject = true, actions = null, draggable = false } = {}) {
  const m = app.model;
  const p = showProject && t.project_id && m.project(t.project_id);
  const cl = t.checklist || [];
  const overdue = !t.done && t.due_date && t.due_date < today();
  const meta = [
    t.started && !t.done && h('span', { class: 'meta started' }, icon('play', 11), 'En marcha'),
    showDate && t.due_date && h('span', { class: 'meta' + (overdue ? ' late' : '') }, icon('cal', 12), relDate(t.due_date), t.due_time ? ' · ' + t.due_time : ''),
    !showDate && t.due_time && h('span', { class: 'meta' }, icon('clock', 12), t.due_time),
    t.estimate_min && h('span', { class: 'meta' }, fmtMin(t.estimate_min)),
    t.deadline && h('span', { class: 'meta' + (t.deadline <= today() ? ' late' : ' dl') }, icon('flag', 12), relDate(t.deadline)),
    p && h('span', { class: 'meta proj', style: { '--area': AREAS[p.area]?.color } }, h('i', { class: 'adot' }), p.name),
    cl.length && h('span', { class: 'meta' }, icon('checklist', 12), `${cl.filter((c) => c.done).length}/${cl.length}`),
    t.notes && h('span', { class: 'meta' }, icon('note', 12)),
  ].filter(Boolean);
  return h('li', { class: 'trow' + (t.done ? ' done' : '') + (t.prio === 'alta' && !t.done ? ' hot' : ''), style: { '--area': AREAS[t.area]?.color || 'var(--acid)' },
    draggable: draggable ? 'true' : null,
    ondragstart: draggable ? (ev) => { ev.dataTransfer.setData('text/task', t.id); ev.dataTransfer.effectAllowed = 'move'; } : null },
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!t.done, 'aria-label': (t.done ? 'Desmarcar: ' : 'Hecha: ') + t.name, onchange: () => toggleTask(t) }), h('span', { class: 'box', 'aria-hidden': 'true' })),
    h('button', { class: 'trow-main', onclick: () => openTask(t.id) },
      h('span', { class: 'trow-t' }, t.prio === 'alta' && !t.done ? h('i', { class: 'hotdot', 'aria-label': 'Prioridad alta' }) : null, t.name),
      meta.length ? h('span', { class: 'trow-meta' }, meta) : null),
    actions ? h('div', { class: 'trow-act' }, actions(t)) : null);
}

export function quickActions(t) {
  const e = app.model.engine;
  const btn = (label, patch, title) => h('button', { class: 'mini', title, onclick: () => e.update('mw_tasks', t.id, patch) }, label);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const tm = tomorrow.getFullYear() + '-' + String(tomorrow.getMonth() + 1).padStart(2, '0') + '-' + String(tomorrow.getDate()).padStart(2, '0');
  return [btn('Hoy', { due_date: today(), list: null }, 'Para hoy'), btn('Mañana', { due_date: tm, list: null }, 'Para mañana')];
}

export function emptyState(ic, title, text) {
  return h('div', { class: 'empty' }, icon(ic, 28), h('p', { class: 'empty-t' }, title), text && h('p', { class: 'muted' }, text));
}
