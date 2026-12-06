// Pestaña YO: racha, semana Mondrian, misiones semanales y cuenta.
import { h, today, addDays, mondayOf, dayShort, AREAS, ask } from '../ui.js';
import { APP_BUILD } from '../app.js';

export function renderYo(app) {
  const m = app.model, e = m.engine;
  const mon = mondayOf(today());
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const streak = m.streak();
  const missions = m.missions(mon);
  return h('div', { class: 'view yo' },
    h('header', { class: 'view-head' }, h('div', { class: 'min0' }, h('p', { class: 'eyebrow' }, 'Tu semana'), h('h1', { class: 'display' }, 'Yo'))),
    h('section', { class: 'stats' },
      stat(streak, streak === 1 ? 'día de racha' : 'días de racha', '🔥'),
      stat(days.reduce((n, d) => n + m.doneOn(d), 0), 'hechas esta semana', '✓'),
      stat(missions.filter((x) => x.done).length + '/' + missions.length, 'misiones', '◆')),
    h('section', {},
      h('h2', { class: 'group-title' }, 'Semana'),
      h('div', { class: 'mondrian', role: 'img', 'aria-label': 'Semana pintada por días con tareas hechas' },
        days.map((d, i) => {
          const n = m.doneOn(d);
          return h('div', { class: `mo-block b${i}` + (n ? ' lit' : '') + (d === today() ? ' is-today' : '') + (d > today() ? ' future' : ''), style: { '--lvl': Math.min(n, 4) } },
            h('span', {}, dayShort(d)), n ? h('b', {}, n) : null);
        }))),
    h('section', {},
      h('h2', { class: 'group-title' }, 'Misiones de la semana'),
      missions.length ? h('ul', { class: 'tasks' }, missions.map((x) => h('li', { class: 'ag-row task' + (x.done ? ' done' : ''), style: { '--area': AREAS[x.area]?.color || 'var(--acid)' } },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!x.done, 'aria-label': 'Hecha: ' + x.name,
          onchange: () => e.update('mw_missions', x.id, { done: !x.done }) }), h('span', { class: 'box', 'aria-hidden': 'true' })),
        h('div', { class: 'ag-body' }, h('span', { class: 'ag-name' }, x.name), x.carried && h('span', { class: 'tag' }, 'Arrastrada')))))
        : h('p', { class: 'muted' }, 'Sin misiones esta semana. El tutor las propone el viernes.')),
    h('section', { class: 'account' },
      h('h2', { class: 'group-title' }, 'Cuenta'),
      h('p', { class: 'muted' }, app.user?.email || ''),
      h('p', { class: 'muted' }, `${{ idle: 'Sincronizado', syncing: 'Sincronizando', offline: 'Sin conexión', error: 'Reintentando' }[e.status] || e.status} · ${e.pending()} cambios pendientes · v${APP_BUILD}`),
      !app.demo && h('button', { class: 'btn ghost', onclick: async () => {
        if (e.pending() && !(await ask('¿Salir?', `Hay ${e.pending()} cambios sin subir. Si sales ahora podrían perderse.`, 'Salir igualmente', true))) return;
        const { signOut } = await import('../data.js'); await signOut(); location.reload();
      } }, 'Cerrar sesión')));
}

function stat(v, label, ico) {
  return h('div', { class: 'stat' }, h('span', { class: 'stat-ico', 'aria-hidden': 'true' }, ico), h('b', { class: 'stat-v' }, v), h('span', { class: 'stat-l' }, label));
}
