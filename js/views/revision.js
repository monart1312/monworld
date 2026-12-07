// REVISIÓN semanal: la semana en números, misiones, lo que necesita atención y estado de proyectos.
import { h, icon, today, addDays, mondayOf, dayShort, shortDate, AREAS, fmtMin, ask, sheet } from '../ui.js';
import { app, go, render } from '../app.js';
import { APP_BUILD } from '../app.js';

export function renderRevision() {
  const m = app.model, e = m.engine;
  const mon = mondayOf(today());
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const doneWeek = days.flatMap((d) => m.doneOn(d));
  const minutes = doneWeek.reduce((s, t) => s + (t.estimate_min || 30), 0);
  const lvl = m.level();
  const missions = m.missions(mon);
  const counts = m.counts();
  const active = m.projects().filter((p) => ['now', 'next'].includes(p.status));
  const noNext = active.filter((p) => !m.nextAction(p));
  const atRisk = active.filter((p) => ['risk', 'late'].includes(m.health(p).key));
  const ideas = m.list('someday').filter((t) => t.idea || /^💡/.test(t.name));
  const maxDay = Math.max(1, ...days.map((d) => m.doneOn(d).length));

  const attention = [
    counts.inbox && ['inbox', `${counts.inbox} en la bandeja sin decidir`, () => go('bandeja')],
    counts.overdue && ['flag', `${counts.overdue} tareas atrasadas`, () => go('hoy')],
    ...atRisk.map((p) => ['proj', `${p.name}: ${m.health(p).label.toLowerCase()}`, () => go('proyecto/' + p.id)]),
    ...noNext.map((p) => ['proj', `${p.name} no tiene siguiente acción`, () => go('proyecto/' + p.id)]),
    ideas.length && ['someday', `${ideas.length} ideas pendientes de hablar con el tutor`, () => go('bandeja/algun')],
  ].filter(Boolean);

  return h('div', { class: 'view revision' },
    h('header', { class: 'view-head' }, h('div', { class: 'min0' }, h('p', { class: 'eyebrow' }, `Semana del ${shortDate(days[0])} al ${shortDate(days[6])}`), h('h1', { class: 'display' }, 'Revisión'))),
    h('section', { class: 'kpis' },
      kpi(doneWeek.length, 'tareas hechas'), kpi(fmtMin(minutes), 'de trabajo hecho'),
      kpi(m.streak(), m.streak() === 1 ? 'día de racha' : 'días de racha', 'fire'), kpi('Nv ' + lvl.lvl, `${lvl.toNext} XP para subir`, 'star')),
    h('section', { class: 'card' },
      h('h2', { class: 'group-title' }, 'Hechas cada día'),
      h('div', { class: 'bars', role: 'img', 'aria-label': 'Tareas hechas por día y área esta semana' },
        days.map((d) => {
          const list = m.doneOn(d);
          return h('div', { class: 'bar-col' + (d === today() ? ' is-today' : '') + (d > today() ? ' future' : '') },
            h('span', { class: 'bar-n' }, list.length || ''),
            h('div', { class: 'bar' }, Object.keys(AREAS).map((a) => {
              const n = list.filter((t) => t.area === a).length;
              return n ? h('i', { style: { height: (n / maxDay) * 100 + '%', background: AREAS[a].color }, title: `${AREAS[a].label}: ${n}` }) : null;
            })),
            h('span', { class: 'bar-d' }, dayShort(d)));
        })),
      h('div', { class: 'legend' }, Object.values(AREAS).map((a) => h('span', {}, h('i', { style: { background: a.color } }), a.label)))),
    weekPlanCard(m, mon),
    h('section', { class: 'card' },
      h('div', { class: 'row-head' }, h('h2', { class: 'group-title' }, 'Misiones de la semana'), h('span', { class: 'muted sm' }, `${missions.filter((x) => x.done).length}/${missions.length}`)),
      h('p', { class: 'hint' }, 'Las 3–5 cosas que harían que esta semana haya valido la pena. Las no hechas pasan a la siguiente.'),
      h('ul', { class: 'tlist' }, missions.map((x) => h('li', { class: 'trow' + (x.done ? ' done' : ''), style: { '--area': AREAS[x.area]?.color || 'var(--acid)' } },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!x.done, 'aria-label': x.name, onchange: () => e.update('mw_missions', x.id, { done: !x.done }) }), h('span', { class: 'box' })),
        h('span', { class: 'trow-main static' }, h('span', { class: 'trow-t' }, x.name))))),
      missions.length < 5 && h('button', { class: 'btn ghost sm', onclick: () => addMission(m, mon, missions) }, icon('plus', 16), 'Misión')),
    h('section', { class: 'card' },
      h('h2', { class: 'group-title' }, 'Necesita atención'),
      attention.length ? h('ul', { class: 'att-list' }, attention.map(([ic, text, fn]) => h('li', {}, h('button', { class: 'att', onclick: fn }, icon(ic, 18), h('span', {}, text), icon('right', 16)))))
        : h('p', { class: 'muted' }, 'Todo en orden.')),
    h('section', { class: 'card' },
      h('h2', { class: 'group-title' }, 'Proyectos activos'),
      h('ul', { class: 'mini-proj' }, active.map((p) => {
        const hl = m.health(p), pct = Math.round(m.progress(p) * 100);
        return h('li', {}, h('button', { class: 'mp', style: { '--area': AREAS[p.area]?.color }, onclick: () => go('proyecto/' + p.id) },
          h('span', { class: 'mp-t' }, p.name), h('span', { class: 'health ' + hl.key }, h('i', {}), hl.label),
          h('span', { class: 'mp-bar' }, h('i', { style: { width: pct + '%' } })), h('span', { class: 'mp-pct' }, pct + '%')));
      }))),
    h('section', { class: 'account' },
      h('p', { class: 'muted sm' }, app.user?.email || '', ' · ', { idle: 'Sincronizado', syncing: 'Sincronizando', offline: 'Sin conexión', error: 'Reintentando' }[e.status] || e.status,
        e.pending() ? ` · ${e.pending()} cambios pendientes` : '', ` · v${APP_BUILD}`),
      !app.demo && h('button', { class: 'btn ghost sm', onclick: async () => {
        if (e.pending() && !(await ask('¿Salir?', `Hay ${e.pending()} cambios sin subir. Si sales ahora podrían perderse.`, 'Salir igualmente', true))) return;
        const { signOut } = await import('../data.js'); await signOut(); location.reload();
      } }, 'Cerrar sesión')));
}

function kpi(v, l, ic) { return h('div', { class: 'kpi' }, ic && icon(ic, 16), h('b', {}, v), h('span', {}, l)); }

function addMission(m, week, missions) {
  const inp = h('input', { class: 'field', placeholder: 'Ej: Entregar el panel de bingo', 'aria-label': 'Misión', 'data-autofocus': '' });
  const area = h('select', { class: 'field', 'aria-label': 'Área' }, Object.entries(AREAS).map(([k, a]) => h('option', { value: k }, a.label)));
  sheet('Nueva misión', h('div', { class: 'stack' }, inp, area), { actions: [{ label: 'Añadir', kind: 'primary', run: async () => {
    if (!inp.value.trim()) return false;
    await m.engine.create('mw_missions', { week, name: inp.value.trim(), area: area.value, position: missions.length + 1, done: false });
  } }] });
}

// Plan de la semana que deja el tutor (mw_settings 'week_plan:<lunes>')
function weekPlanCard(m, mon) {
  const wp = m.settings('week_plan:' + mon);
  if (!wp) return null;
  return h('section', { class: 'card week-plan' },
    h('div', { class: 'row-head' }, h('h2', { class: 'group-title' }, icon('tutor', 18), 'Plan de la semana'), h('button', { class: 'btn ghost sm', onclick: () => go('calendario') }, 'Ver en el calendario')),
    wp.summary && h('p', { class: 'tutor-t' }, wp.summary),
    Array.isArray(wp.days) && h('ul', { class: 'wp-days' }, wp.days.map((x) => h('li', {}, h('b', {}, x.day), h('span', {}, x.focus)))),
    Array.isArray(wp.questions) && wp.questions.length ? h('div', {}, h('p', { class: 'sec' }, 'Preguntas del tutor'), h('ul', { class: 'wp-q' }, wp.questions.map((q) => h('li', {}, q)))) : null);
}
