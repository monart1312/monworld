// HOY: plan del tutor, carga del día, AHORA, línea de tiempo y lo que queda sin hora.
import { h, icon, today, addDays, longDate, fmtMin, AREAS, toast } from '../ui.js';
import { app, toggleTask, render, go } from '../app.js';
import { postponePatch } from '../logic.js';
import { timeGrid, draggableTask } from './timegrid.js';
import { taskRow, quickActions, emptyState } from './rows.js';
import { openCapture } from './capture.js';

const skip = new Set();

export function renderHoy() {
  const m = app.model, d = today();
  const wide = document.body.dataset.layout === 'wide';
  const loose = m.tasksOn(d).filter((t) => !t.due_time);
  const overdue = m.overdue(d);
  const lvl = m.level();

  const side = h('div', { class: 'hoy-side' },
    h('section', { class: 'card' },
      h('div', { class: 'row-head' }, h('h3', {}, 'Sin hora hoy'), h('button', { class: 'btn ghost sm', onclick: () => openCapture({ date: d }) }, icon('plus', 16), 'Añadir')),
      wide && loose.some((t) => !t.done) && h('p', { class: 'hint' }, 'Arrástralas a la línea de tiempo para darles hora.'),
      loose.length ? h('ul', { class: 'tlist' }, loose.map((t) => wide && !t.done ? h('li', {}, draggableTask(t)) : taskRow(t, { showDate: false })))
        : h('p', { class: 'muted' }, 'Todo lo de hoy tiene su hueco.')),
    overdue.length ? h('section', { class: 'card warn' },
      h('div', { class: 'row-head' }, h('h3', {}, 'Atrasadas'), h('span', { class: 'count' }, overdue.length)),
      h('ul', { class: 'tlist' }, overdue.slice(0, 8).map((t) => taskRow(t, { actions: quickActions }))),
      overdue.length > 8 && h('button', { class: 'btn ghost sm', onclick: () => go('bandeja/proximo') }, `Ver las ${overdue.length}`)) : null,
    inboxNudge(m));

  return h('div', { class: 'view hoy' },
    h('header', { class: 'view-head' },
      h('div', { class: 'min0' }, h('p', { class: 'eyebrow' }, longDate(d)), h('h1', { class: 'display' }, 'Hoy')),
      h('div', { class: 'head-actions' },
        h('button', { class: 'game-pill', onclick: () => go('revision'), title: `Nivel ${lvl.lvl} · faltan ${lvl.toNext} XP` },
          icon('fire', 16), h('b', {}, m.streak()), h('span', { class: 'sep' }), h('span', {}, 'Nv ', lvl.lvl),
          h('i', { class: 'lvl-bar' }, h('i', { style: { width: Math.round(lvl.pct * 100) + '%' } }))),
        h('button', { class: 'icon-btn', 'aria-label': 'Revisión semanal', onclick: () => go('revision') }, icon('review', 22)))),
    tutorCard(m, d),
    loadBar(m, d),
    ahoraCard(m),
    h('div', { class: 'hoy-grid' },
      h('section', { class: 'card tl-card' },
        h('div', { class: 'row-head' }, h('h3', {}, 'Tu día'), h('span', { class: 'muted sm' }, 'Toca un hueco para apuntar a esa hora')),
        timeGrid([d], { hourPx: wide ? 60 : 56 })),
      side));
}

function tutorCard(m, d) {
  const plan = m.settings('tutor_plan:' + d);
  const close = m.settings('tutor_close:' + addDays(d, -1));
  if (!plan && !close) return null;
  return h('section', { class: 'tutor' },
    plan?.quote && h('blockquote', { class: 'quote' }, h('p', {}, '“', plan.quote, '”'), plan.author && h('cite', {}, '— ', plan.author)),
    h('span', { class: 'tutor-ic' }, icon('tutor', 22)),
    h('div', { class: 'min0' },
      h('p', { class: 'eyebrow' }, 'Tu tutor'),
      plan && h('p', { class: 'tutor-t' }, plan.summary),
      plan && h('p', { class: 'muted sm' }, `${plan.blocks} bloques planificados · ${fmtMin(plan.minutes)}`),
      close && h('p', { class: 'muted sm' }, 'Cierre de ayer: ', close.note),
      Array.isArray(plan?.questions) && plan.questions.length ? h('ul', { class: 'wp-q' }, plan.questions.map((q) => h('li', {}, q))) : null));
}

function loadBar(m, d) {
  const L = m.load(d);
  const pct = (x) => Math.min(100, (x / L.max) * 100) + '%';
  const msg = L.weekend ? (L.planned > L.max ? `Finde: te pasas ${fmtMin(L.planned - L.max)}` : 'Finde: poco trabajo, toca descansar')
    : L.state === 'over' ? `Te pasas ${fmtMin(L.planned - L.max)} del máximo` : L.state === 'light' ? `Día ligero: hay hueco para ${fmtMin(L.target - L.planned)} más` : 'Día bien cargado';
  return h('section', { class: 'load ' + L.state, 'aria-label': 'Carga del día' },
    h('div', { class: 'load-top' },
      h('span', {}, h('b', {}, fmtMin(L.planned)), ' planificadas · ', h('b', {}, fmtMin(L.done)), ' hechas'),
      h('span', { class: 'load-msg' }, msg)),
    h('div', { class: 'load-bar' },
      h('i', { class: 'load-plan', style: { width: pct(L.planned) } }),
      h('i', { class: 'load-done', style: { width: pct(L.done) } }),
      h('i', { class: 'load-mark', style: { left: pct(L.target) }, title: 'Objetivo ' + fmtMin(L.target) }),
      h('i', { class: 'load-mark max', style: { left: '100%' } })),
    h('div', { class: 'load-legend' }, h('span', {}, '0'), h('span', { style: { left: pct(L.target) } }, fmtMin(L.target)), h('span', { class: 'r' }, fmtMin(L.max))));
}

function ahoraCard(m) {
  const pick = m.ahora(skip);
  if (pick?.wrapped) skip.clear();
  if (!pick) return h('section', { class: 'ahora empty' }, h('p', { class: 'eyebrow' }, 'Ahora'), h('p', { class: 'ahora-title' }, 'Nada pendiente. Buen trabajo.'));
  const t = pick.task, p = t.project_id && m.project(t.project_id);
  return h('section', { class: 'ahora', style: { '--area': AREAS[t.area]?.color || 'var(--acid)' } },
    h('div', { class: 'min0' },
      h('p', { class: 'eyebrow' }, 'Ahora · ', pick.why),
      pick.wrapped && h('p', { class: 'muted sm' }, 'Ya las has visto todas: empieza por esta.'),
      h('p', { class: 'ahora-title' }, t.name),
      h('p', { class: 'muted sm' }, [p && p.name, t.estimate_min && fmtMin(t.estimate_min), t.due_time].filter(Boolean).join(' · '))),
    h('div', { class: 'ahora-actions' },
      h('button', { class: 'btn primary', onclick: () => { skip.clear(); toggleTask(t); } }, '✓ Hecho'),
      pick.late && h('button', { class: 'btn ghost', title: 'Pasarla a mañana a la misma hora', onclick: () => postpone(m, t) }, 'Mañana'),
      h('button', { class: 'btn ghost', onclick: () => { skip.add(t.id); render(); } }, 'Otra')));
}

async function postpone(m, t) {
  const prev = { due_date: t.due_date, list: t.list ?? null };
  await m.engine.update('mw_tasks', t.id, postponePatch(t, today()));
  toast('Movida a mañana' + (t.due_time ? ' · ' + t.due_time : ''), { action: 'Deshacer', onAction: () => m.engine.update('mw_tasks', t.id, prev) });
}

function inboxNudge(m) {
  const n = m.counts().inbox;
  if (!n) return null;
  return h('button', { class: 'card nudge', onclick: () => go('bandeja') }, icon('inbox', 20),
    h('span', { class: 'min0' }, h('b', {}, `${n} en la bandeja`), h('span', { class: 'muted sm block' }, 'Decide dónde va cada una')), icon('right', 18));
}
