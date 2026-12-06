// PROYECTOS: lista por área con salud y avance; ficha con hitos, tareas dentro de cada hito y notas.
import { h, icon, sheet, toast, ask, today, relDate, shortDate, AREAS } from '../ui.js';
import { app, render, go, completeMilestone } from '../app.js';
import { taskRow, emptyState } from './rows.js';
import { openCapture } from './capture.js';

const STATUS = [['now', 'Ahora'], ['next', 'Siguiente'], ['later', 'Más adelante'], ['paused', 'En pausa'], ['done', 'Terminado']];
const FILTERS = [['activos', 'Activos'], ['pausa', 'En pausa'], ['hechos', 'Terminados']];

export function renderProyectos() {
  const m = app.model, st = app.state;
  st.projFilter ||= 'activos';
  const f = st.projFilter;
  const ps = m.projects().filter((p) => f === 'activos' ? !['paused', 'done'].includes(p.status) : f === 'pausa' ? p.status === 'paused' : p.status === 'done');
  return h('div', { class: 'view proyectos' },
    h('header', { class: 'view-head' },
      h('div', { class: 'min0' }, h('p', { class: 'eyebrow' }, `${ps.length} proyectos`), h('h1', { class: 'display' }, 'Proyectos')),
      h('button', { class: 'btn primary sm', onclick: newProject }, icon('plus', 16), 'Proyecto')),
    h('div', { class: 'seg', role: 'tablist' }, FILTERS.map(([k, l]) =>
      h('button', { role: 'tab', class: 'seg-btn' + (f === k ? ' on' : ''), 'aria-selected': String(f === k), onclick: () => { st.projFilter = k; render(); } }, l))),
    ps.length ? Object.entries(AREAS).map(([k, a]) => {
      const g = ps.filter((p) => p.area === k);
      if (!g.length) return null;
      return h('section', { class: 'p-area-group' },
        h('h2', { class: 'group-title' }, h('i', { class: 'adot lg', style: { background: a.color } }), a.label, h('span', { class: 'count' }, g.length)),
        h('ul', { class: 'p-list' }, g.map((p) => projectRow(m, p))));
    }) : emptyState('proj', 'Nada por aquí', f === 'activos' ? 'Crea un proyecto o reactiva uno en pausa.' : null));
}

function ring(pct, size = 40) {
  const r = 16, c = 2 * Math.PI * r;
  const el = h('span', { class: 'ring', style: { width: size + 'px', height: size + 'px' } });
  el.innerHTML = `<svg viewBox="0 0 40 40" width="${size}" height="${size}"><circle cx="20" cy="20" r="${r}" fill="none" stroke="var(--ink-3)" stroke-width="4"/><circle cx="20" cy="20" r="${r}" fill="none" stroke="var(--area)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" transform="rotate(-90 20 20)"/></svg><b>${Math.round(pct * 100)}<small>%</small></b>`;
  return el;
}

function healthBadge(hl) { return h('span', { class: 'health ' + hl.key }, h('i', {}), hl.label); }

function projectRow(m, p) {
  const hl = m.health(p), pct = m.progress(p), cur = m.currentMilestone(p), next = m.nextAction(p);
  const open = m.projectTasks(p.id).filter((t) => !t.done).length;
  return h('li', {}, h('button', { class: 'p-row', style: { '--area': AREAS[p.area]?.color }, onclick: () => go('proyecto/' + p.id) },
    ring(pct),
    h('span', { class: 'p-row-main' },
      h('span', { class: 'p-row-t' }, p.name),
      h('span', { class: 'p-row-sub' }, cur ? h('span', {}, icon('flag', 12), ' ', cur.name, cur.target_date ? ` · ${relDate(cur.target_date)}` : '') : h('span', { class: 'muted' }, 'Sin hitos'),
        next ? h('span', { class: 'p-next' }, '→ ', next.name) : h('span', { class: 'warn-t' }, 'Sin siguiente acción'))),
    h('span', { class: 'p-row-side' }, healthBadge(hl),
      h('span', { class: 'muted sm' }, p.target_date ? shortDate(p.target_date) : '', open ? ` · ${open} abiertas` : ''))));
}

export function renderProyecto(id) {
  const m = app.model, e = m.engine, p = m.project(id);
  if (!p) return h('div', { class: 'view' }, emptyState('proj', 'Proyecto no encontrado'), h('button', { class: 'btn', onclick: () => go('proyectos') }, 'Volver'));
  const ms = m.milestones(id), tasks = m.projectTasks(id);
  const hl = m.health(p), pct = m.progress(p), next = m.nextAction(p);
  const up = (patch) => e.update('mw_projects', id, patch);
  const daysLeft = p.target_date ? Math.round((new Date(p.target_date) - new Date(today())) / 86400000) : null;
  const name = h('textarea', { class: 'p-title', rows: 1, 'aria-label': 'Nombre del proyecto', onchange: (ev) => up({ name: ev.target.value.trim() || p.name }) }); name.value = p.name;
  const goal = h('textarea', { class: 'p-goal-in', rows: 2, placeholder: '¿Qué significa terminado? (objetivo)', 'aria-label': 'Objetivo', onchange: (ev) => up({ goal: ev.target.value }) }); goal.value = p.goal || '';
  const notes = h('textarea', { class: 'field notes', rows: 4, placeholder: 'Notas, enlaces, referencias…', 'aria-label': 'Notas del proyecto', onchange: (ev) => up({ notes: ev.target.value }) }); notes.value = p.notes || '';
  const loose = tasks.filter((t) => !t.milestone_id || !ms.some((x) => x.id === t.milestone_id));

  return h('div', { class: 'view proyecto', style: { '--area': AREAS[p.area]?.color } },
    h('button', { class: 'back', onclick: () => go('proyectos') }, icon('left', 18), 'Proyectos'),
    h('header', { class: 'p-head' },
      h('div', { class: 'p-head-top' },
        h('span', { class: 'eyebrow' }, AREAS[p.area]?.label), healthBadge(hl)),
      name, goal,
      h('div', { class: 'p-props' },
        prop('Estado', h('select', { class: 'field', onchange: (ev) => up({ status: ev.target.value }) }, STATUS.map(([v, l]) => h('option', { value: v, selected: (p.status || 'next') === v }, l)))),
        prop('Fecha objetivo', h('input', { type: 'date', class: 'field', value: p.target_date || '', onchange: (ev) => up({ target_date: ev.target.value || null }) })),
        prop('Área', h('select', { class: 'field', onchange: (ev) => up({ area: ev.target.value }) }, Object.entries(AREAS).map(([k, a]) => h('option', { value: k, selected: p.area === k }, a.label)))))),
    h('section', { class: 'kpis' },
      kpi(Math.round(pct * 100) + '%', 'avance'), kpi(`${ms.filter((x) => x.done).length}/${ms.length}`, 'hitos'),
      kpi(tasks.filter((t) => !t.done).length, 'tareas abiertas'),
      kpi(daysLeft == null ? '—' : daysLeft < 0 ? `${-daysLeft}` : daysLeft, daysLeft == null ? 'sin fecha' : daysLeft < 0 ? 'días tarde' : 'días restantes')),
    h('div', { class: 'p-progress' }, h('i', { style: { width: Math.round(pct * 100) + '%' } })),
    h('section', { class: 'next-card' + (next ? '' : ' none') },
      h('p', { class: 'eyebrow' }, 'Siguiente acción'),
      next ? h('ul', { class: 'tlist' }, taskRow(next, { showProject: false }))
        : h('div', { class: 'row-head' }, h('p', {}, 'Este proyecto no tiene siguiente paso.'), h('button', { class: 'btn primary sm', onclick: () => openCapture({ project_id: id, title: 'Siguiente acción' }) }, 'Definirlo'))),
    h('section', {},
      h('div', { class: 'row-head' }, h('h2', { class: 'group-title' }, 'Hitos'), h('button', { class: 'btn ghost sm', onclick: () => addMilestone(m, p, ms) }, icon('plus', 16), 'Hito')),
      ms.length ? h('ol', { class: 'ms-list' }, ms.map((x, i) => milestoneBlock(m, p, x, i, ms, tasks))) : h('p', { class: 'muted' }, 'Divide el proyecto en 3–6 hitos con fecha. El tutor también puede proponerlos contigo.')),
    loose.length ? h('section', {}, h('h2', { class: 'group-title' }, 'Tareas sin hito'), h('ul', { class: 'tlist' }, loose.sort((a, b) => a.done - b.done).map((t) => taskRow(t, { showProject: false })))) : null,
    h('section', {}, h('h2', { class: 'group-title' }, 'Notas'), notes),
    h('div', { class: 'p-danger' }, h('button', { class: 'btn ghost sm danger-t', onclick: async () => {
      if (!(await ask('¿Archivar proyecto?', 'Pasa a Terminados. No se borra nada.', 'Archivar'))) return;
      await up({ status: 'done' }); toast('Proyecto archivado'); go('proyectos');
    } }, 'Archivar proyecto')));
}

function prop(label, control) { return h('label', { class: 'p-prop' }, h('span', { class: 'lbl' }, label), control); }
function kpi(v, l) { return h('div', { class: 'kpi' }, h('b', {}, v), h('span', {}, l)); }

function milestoneBlock(m, p, x, i, all, tasks) {
  const e = m.engine, st = app.state;
  st.msOpen ||= {};
  const mt = tasks.filter((t) => t.milestone_id === x.id).sort((a, b) => a.done - b.done);
  const done = mt.filter((t) => t.done).length;
  const current = !x.done && all.slice(0, i).every((y) => y.done);
  const open = st.msOpen[x.id] ?? (current || mt.some((t) => !t.done && t.due_date));
  const late = !x.done && x.target_date && x.target_date < today();
  const notes = h('textarea', { class: 'field notes sm', rows: 2, placeholder: 'Notas del hito…', 'aria-label': 'Notas de ' + x.name, onchange: (ev) => e.update('mw_milestones', x.id, { notes: ev.target.value }) });
  notes.value = x.notes || '';
  return h('li', { class: 'ms' + (x.done ? ' done' : '') + (current ? ' current' : '') + (open ? ' open' : '') },
    h('div', { class: 'ms-head' },
      h('button', { class: 'ms-dot', 'aria-label': (x.done ? 'Reabrir ' : 'Completar ') + x.name, onclick: () => completeMilestone(x) }, x.done ? '✓' : String(i + 1)),
      h('button', { class: 'ms-main', 'aria-expanded': String(open), onclick: () => { st.msOpen[x.id] = !open; render(); } },
        h('span', { class: 'ms-t' }, x.name),
        h('span', { class: 'ms-meta' },
          x.target_date && h('span', { class: late ? 'late' : '' }, icon('flag', 12), ' ', relDate(x.target_date)),
          mt.length ? h('span', {}, `${done}/${mt.length} tareas`) : h('span', { class: 'muted' }, 'sin tareas'),
          !x.done && mt.length && done === mt.length ? h('span', { class: 'tag ready' }, '✓ Listo para cerrar') : current && h('span', { class: 'tag cur' }, 'En curso'))),
      h('input', { type: 'date', class: 'ms-date', value: x.target_date || '', 'aria-label': 'Fecha del hito', onchange: (ev) => e.update('mw_milestones', x.id, { target_date: ev.target.value || null }) })),
    open && h('div', { class: 'ms-body' },
      mt.length ? h('ul', { class: 'tlist' }, mt.map((t) => taskRow(t, { showProject: false }))) : null,
      h('button', { class: 'btn ghost sm add-in', onclick: () => openCapture({ project_id: p.id, milestone_id: x.id, area: p.area, title: 'Tarea en «' + x.name + '»' }) }, icon('plus', 16), 'Añadir tarea'),
      notes));
}

function addMilestone(m, p, ms) {
  const inp = h('input', { class: 'field', placeholder: 'Ej: Animática aprobada', 'aria-label': 'Nombre del hito', 'data-autofocus': '' });
  const date = h('input', { type: 'date', class: 'field', 'aria-label': 'Fecha objetivo' });
  sheet('Nuevo hito', h('div', { class: 'stack' }, inp, h('label', { class: 'p-prop' }, h('span', { class: 'lbl' }, 'Fecha objetivo'), date)), {
    actions: [{ label: 'Añadir', kind: 'primary', run: async () => {
      const name = inp.value.trim(); if (!name) return false;
      await m.engine.create('mw_milestones', { project_id: p.id, name, position: (ms.at(-1)?.position || 0) + 1, target_date: date.value || null, done: false });
    } }] });
}

function newProject() {
  const m = app.model;
  const inp = h('input', { class: 'field', placeholder: 'Nombre del proyecto', 'aria-label': 'Nombre', 'data-autofocus': '' });
  const goal = h('input', { class: 'field', placeholder: 'Terminado = …', 'aria-label': 'Objetivo' });
  const area = h('select', { class: 'field', 'aria-label': 'Área' }, Object.entries(AREAS).map(([k, a]) => h('option', { value: k }, a.label)));
  const date = h('input', { type: 'date', class: 'field', 'aria-label': 'Fecha objetivo' });
  sheet('Nuevo proyecto', h('div', { class: 'stack' }, inp, goal, h('div', { class: 'two' }, area, date)), {
    actions: [{ label: 'Crear', kind: 'primary', run: async () => {
      const name = inp.value.trim(); if (!name) return false;
      const row = await m.engine.create('mw_projects', { name, goal: goal.value.trim() || null, area: area.value, target_date: date.value || null, status: 'next', priority: 50, created_at: new Date().toISOString() });
      go('proyecto/' + row.id);
    } }] });
}
