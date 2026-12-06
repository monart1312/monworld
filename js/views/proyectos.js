// Pestaña PROYECTOS: lista por estado + detalle con camino de hitos y notas por hito.
import { h, AREAS, sheet, toast } from '../ui.js';
import { render, app as appRef } from '../app.js';
import { taskRow } from './hoy.js';

const GROUPS = [['now', 'Ahora'], ['next', 'Siguiente'], ['later', 'Más adelante'], ['paused', 'En pausa'], ['done', 'Terminados']];

export function renderProyectos(app) {
  const m = app.model, ps = m.projects();
  const detail = document.getElementById('detail');
  const sel = app.state.project && m.project(app.state.project);
  const list = h('div', { class: 'view proyectos' },
    h('header', { class: 'view-head' }, h('div', { class: 'min0' }, h('p', { class: 'eyebrow' }, 'Mapa'), h('h1', { class: 'display' }, 'Proyectos'))),
    GROUPS.map(([st, label]) => {
      const g = ps.filter((p) => (p.status || 'next') === st);
      if (!g.length) return null;
      return h('section', { class: 'p-group' }, h('h2', { class: 'group-title' }, label, h('span', { class: 'muted' }, g.length)),
        h('div', { class: 'p-grid' }, g.map((p) => projectCard(m, p, sel && sel.id === p.id))));
    }),
    inboxBlock(m));

  // Detalle: panel lateral en escritorio, hoja a pantalla completa en móvil/tablet.
  if (sel) {
    const body = projectDetail(m, sel);
    if (document.body.dataset.layout === 'wide') {
      detail.hidden = false; detail.replaceChildren(body);
    } else {
      detail.hidden = true;
      queueMicrotask(() => openDetailSheet(sel));
    }
  } else { detail.hidden = true; detail.replaceChildren(); }
  return list;
}

let openSheetFor = null;
function openDetailSheet(p) {
  if (openSheetFor === p.id && document.querySelector('.sheet-wrap.proj')) {
    document.querySelector('.sheet-wrap.proj .sheet-body').replaceChildren(projectDetail(appRef.model, p));
    return;
  }
  openSheetFor = p.id;
  const s = sheet(p.name, projectDetail(appRef.model, p), { onClose: () => { openSheetFor = null; appRef.state.project = null; render(); } });
  s.el.classList.add('proj');
}

function projectCard(m, p, active) {
  const ms = m.milestones(p.id), done = ms.filter((x) => x.done).length;
  const next = ms.find((x) => !x.done);
  return h('button', { class: 'p-card' + (active ? ' active' : ''), style: { '--area': AREAS[p.area]?.color || 'var(--acid)' },
    onclick: () => { appRef.state.project = p.id; render(); } },
    h('span', { class: 'p-area' }, AREAS[p.area]?.label || ''),
    h('span', { class: 'p-name' }, p.name),
    next && h('span', { class: 'p-next' }, '→ ', next.name),
    h('span', { class: 'p-bar', 'aria-label': `${done} de ${ms.length} hitos` },
      ms.map((x) => h('i', { class: x.done ? 'on' : '' }))));
}

function projectDetail(m, p) {
  const e = m.engine, ms = m.milestones(p.id);
  const tasks = m.tasks().filter((t) => t.project_id === p.id && !t.done);
  const statusSel = h('select', { class: 'field', 'aria-label': 'Estado', onchange: (ev) => e.update('mw_projects', p.id, { status: ev.target.value }) },
    GROUPS.map(([v, l]) => h('option', { value: v, selected: (p.status || 'next') === v }, l)));
  return h('div', { class: 'p-detail', style: { '--area': AREAS[p.area]?.color || 'var(--acid)' } },
    document.body.dataset.layout === 'wide' && h('div', { class: 'row-head' },
      h('h2', { class: 'display sm' }, p.name),
      h('button', { class: 'icon-btn', 'aria-label': 'Cerrar', onclick: () => { appRef.state.project = null; render(); } }, '✕')),
    p.goal && h('p', { class: 'p-goal' }, p.goal),
    h('div', { class: 'cap-row' }, h('span', { class: 'lbl' }, 'Estado'), statusSel),
    h('h3', { class: 'sec' }, 'Camino'),
    h('ol', { class: 'path' }, ms.map((x, i) => milestoneNode(e, x, i, ms)),
      h('li', { class: 'path-add' }, h('button', { class: 'btn ghost sm', onclick: () => addMilestone(e, p, ms) }, '+ Hito'))),
    tasks.length ? h('div', {}, h('h3', { class: 'sec' }, 'Tareas abiertas'), h('ul', { class: 'tasks' }, tasks.map((t) => taskRow(t)))) : null);
}

function milestoneNode(e, x, i, all) {
  const current = !x.done && all.slice(0, i).every((y) => y.done);
  const notes = h('textarea', { class: 'field notes', rows: 2, placeholder: 'Notas del hito…', 'aria-label': 'Notas de ' + x.name,
    onblur: (ev) => { if ((ev.target.value || '') !== (x.notes || '')) e.update('mw_milestones', x.id, { notes: ev.target.value }); } });
  notes.value = x.notes || '';
  return h('li', { class: 'node' + (x.done ? ' done' : '') + (current ? ' current' : '') },
    h('button', { class: 'node-dot', 'aria-label': (x.done ? 'Desmarcar ' : 'Completar ') + x.name,
      onclick: () => { e.update('mw_milestones', x.id, { done: !x.done, done_at: x.done ? null : new Date().toISOString() }); if (!x.done) toast('Hito conseguido 🏁'); } },
      x.done ? '✓' : String(i + 1)),
    h('div', { class: 'node-body' }, h('span', { class: 'node-name' }, x.name), notes));
}

function addMilestone(e, p, ms) {
  const inp = h('input', { class: 'field', placeholder: 'Nombre del hito', 'aria-label': 'Nombre del hito' });
  sheet('Nuevo hito', inp, { actions: [{ label: 'Añadir', kind: 'primary', run: async () => {
    const name = inp.value.trim(); if (!name) return false;
    await e.create('mw_milestones', { project_id: p.id, name, position: (ms.at(-1)?.position || 0) + 1 });
  } }] });
}

function inboxBlock(m) {
  const items = m.inbox();
  if (!items.length) return null;
  return h('section', { class: 'p-group inbox' },
    h('h2', { class: 'group-title' }, '💡 Bandeja de ideas', h('span', { class: 'muted' }, items.length)),
    h('p', { class: 'muted' }, 'Ideas sin decidir. No entran en el plan hasta que lo hablemos.'),
    h('ul', { class: 'tasks' }, items.map((i) => h('li', { class: 'ag-row idea' },
      h('div', { class: 'ag-body' }, h('span', { class: 'ag-name' }, i.text)),
      h('button', { class: 'btn ghost sm', onclick: () => m.engine.update('mw_inbox', i.id, { processed_at: new Date().toISOString() }) }, 'Archivar')))));
}
