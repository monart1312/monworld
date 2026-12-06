// Ficha de tarea y de evento. Todo se guarda al momento (sin botón "Guardar").
import { h, icon, sheet, ask, toast, today, addDays, mondayOf, AREAS, relDate } from '../ui.js';
import { app, toggleTask } from '../app.js';

const DURS = [0, 15, 30, 45, 60, 90, 120, 180, 240, 360];
const durLabel = (m) => !m ? 'Sin duración' : m < 60 ? `${m} min` : `${m / 60} h`.replace('.5 h', ' h 30');
const REPEATS = [['', 'No se repite'], ['daily', 'Cada día'], ['weekdays', 'Días laborables'], ['weekly', 'Cada semana'], ['monthly', 'Cada mes']];

function drawerOpts(extra = {}) { return { ...extra, drawer: document.body.dataset.layout === 'wide' }; }

export function openTask(id) {
  const m = app.model, e = m.engine;
  const t0 = m.task(id); if (!t0) return;
  const up = (patch) => e.update('mw_tasks', id, patch);
  const cur = () => m.task(id) || t0;

  const title = h('textarea', { class: 'td-title', rows: 1, 'aria-label': 'Título', oninput: autosize,
    onchange: (ev) => up({ name: ev.target.value.trim() || cur().name }) });
  title.value = t0.name;

  // ---- Cuándo ----
  const sat = (() => { const d = new Date(); const add = (6 - d.getDay() + 7) % 7 || 7; return addDays(today(), add === 7 ? 6 : add); })();
  const when = [
    ['Hoy', { due_date: today(), list: null }], ['Mañana', { due_date: addDays(today(), 1), list: null }],
    ['Finde', { due_date: sat, list: null }], ['Próx. semana', { due_date: addDays(mondayOf(today()), 7), list: null }],
    ['Cuando sea', { due_date: null, due_time: null, list: null }], ['Algún día', { due_date: null, due_time: null, list: 'someday' }],
  ];
  const dateIn = h('input', { type: 'date', class: 'field', value: t0.due_date || '', 'aria-label': 'Fecha', onchange: (ev) => up({ due_date: ev.target.value || null, list: null }).then(refresh) });
  const timeIn = h('input', { type: 'time', class: 'field', step: 900, value: t0.due_time || '', 'aria-label': 'Hora', onchange: (ev) => up({ due_time: ev.target.value || null, ...(ev.target.value && !cur().due_date ? { due_date: today() } : {}) }).then(refresh) });
  const durSel = h('select', { class: 'field', 'aria-label': 'Duración', onchange: (ev) => up({ estimate_min: +ev.target.value || null }) },
    DURS.map((d) => h('option', { value: d, selected: (t0.estimate_min || 0) === d }, durLabel(d))));
  const dlIn = h('input', { type: 'date', class: 'field', value: t0.deadline || '', 'aria-label': 'Fecha límite', onchange: (ev) => up({ deadline: ev.target.value || null }) });

  // ---- Proyecto / hito ----
  const projSel = h('select', { class: 'field', 'aria-label': 'Proyecto', onchange: (ev) => up({ project_id: ev.target.value || null, milestone_id: null, ...(ev.target.value ? { area: m.project(ev.target.value)?.area || cur().area } : {}) }).then(refresh) },
    h('option', { value: '' }, 'Sin proyecto'),
    Object.entries(AREAS).map(([k, a]) => h('optgroup', { label: a.label },
      m.projects().filter((p) => p.area === k && p.status !== 'done').map((p) => h('option', { value: p.id, selected: t0.project_id === p.id }, p.name)))));
  const msSel = h('select', { class: 'field', 'aria-label': 'Hito', onchange: (ev) => up({ milestone_id: ev.target.value || null }) });
  function fillMs() {
    const pid = cur().project_id; msSel.replaceChildren(h('option', { value: '' }, pid ? 'Sin hito' : '—'));
    msSel.disabled = !pid;
    if (pid) for (const x of m.milestones(pid)) msSel.append(h('option', { value: x.id, selected: cur().milestone_id === x.id }, (x.done ? '✓ ' : '') + x.name));
  }
  fillMs();

  const seg = (opts, val, on) => h('div', { class: 'seg sm' }, opts.map(([v, l]) =>
    h('button', { type: 'button', class: 'seg-btn' + (val === v ? ' on' : ''), 'aria-pressed': String(val === v), onclick: (ev) => { on(v); [...ev.currentTarget.parentNode.children].forEach((b) => { b.classList.toggle('on', b === ev.currentTarget); b.setAttribute('aria-pressed', String(b === ev.currentTarget)); }); } }, l)));
  const areaSeg = seg(Object.entries(AREAS).map(([k, a]) => [k, a.label]), t0.area, (v) => up({ area: v }));
  const prioSeg = seg([['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']], t0.prio || 'media', (v) => up({ prio: v }));
  const repSel = h('select', { class: 'field', 'aria-label': 'Repetir', onchange: (ev) => up({ repeat: ev.target.value || null }) },
    REPEATS.map(([v, l]) => h('option', { value: v, selected: (t0.repeat || '') === v }, l)));

  const notes = h('textarea', { class: 'field notes', rows: 3, placeholder: 'Notas…', 'aria-label': 'Notas', oninput: autosize, onchange: (ev) => up({ notes: ev.target.value }) });
  notes.value = t0.notes || '';

  const checklist = h('ul', { class: 'cl' });
  function drawChecklist() {
    const items = cur().checklist || [];
    checklist.replaceChildren(...items.map((c, i) => h('li', { class: 'cl-item' + (c.done ? ' done' : '') },
      h('label', { class: 'check sm' }, h('input', { type: 'checkbox', checked: c.done, 'aria-label': c.text, onchange: () => saveCl(items.map((x, j) => j === i ? { ...x, done: !x.done } : x)) }), h('span', { class: 'box' })),
      h('input', { class: 'cl-text', value: c.text, 'aria-label': 'Paso', onchange: (ev) => saveCl(items.map((x, j) => j === i ? { ...x, text: ev.target.value } : x)) }),
      h('button', { class: 'icon-btn sm', 'aria-label': 'Quitar paso', onclick: () => saveCl(items.filter((_, j) => j !== i)) }, icon('close', 16)))),
    h('li', { class: 'cl-add' }, h('input', { class: 'cl-text', placeholder: '+ Añadir paso', 'aria-label': 'Añadir paso',
      onkeydown: (ev) => { if (ev.key === 'Enter' && ev.target.value.trim()) { saveCl([...items, { id: 'c' + Date.now(), text: ev.target.value.trim(), done: false }]); } } })));
  }
  const saveCl = (list) => up({ checklist: list }).then(() => { drawChecklist(); checklist.querySelector('.cl-add input')?.focus(); });
  drawChecklist();

  const doneBtn = h('label', { class: 'check lg' }, h('input', { type: 'checkbox', checked: !!t0.done, 'aria-label': 'Hecha', onchange: () => toggleTask(cur()) }), h('span', { class: 'box' }));
  const status = h('p', { class: 'td-status muted' });
  function refresh() {
    const t = cur();
    dateIn.value = t.due_date || ''; timeIn.value = t.due_time || '';
    fillMs();
    status.textContent = t.done ? 'Hecha' : t.due_date ? `${relDate(t.due_date)}${t.due_time ? ' · ' + t.due_time : ''}` : t.list === 'someday' ? 'Algún día' : t.list === 'inbox' ? 'En la bandeja' : 'Cuando sea';
  }
  refresh();

  const body = h('div', { class: 'td' },
    h('div', { class: 'td-top' }, doneBtn, h('div', { class: 'min0 grow' }, title, status)),
    h('div', { class: 'td-chips' }, when.map(([l, patch]) => h('button', { class: 'chip', onclick: () => up(patch).then(refresh) }, l))),
    row('cal', 'Fecha', dateIn), row('clock', 'Hora', h('div', { class: 'two' }, timeIn, durSel)),
    row('flag', 'Límite', dlIn),
    row('proj', 'Proyecto', h('div', { class: 'stack' }, projSel, msSel)),
    row('dot', 'Área', areaSeg), row('bolt', 'Prioridad', prioSeg), row('repeat', 'Repetir', repSel),
    row('checklist', 'Pasos', checklist),
    row('note', 'Notas', notes),
    h('div', { class: 'td-foot' },
      h('button', { class: 'btn ghost sm', onclick: () => up({ due_date: null, due_time: null, list: 'inbox' }).then(() => { toast('Movida a la bandeja'); s.close(); }) }, icon('inbox', 16), 'A la bandeja'),
      h('button', { class: 'btn ghost sm danger-t', onclick: async () => {
        if (!(await ask('¿Borrar tarea?', `"${cur().name}" irá a la papelera. Puedes deshacerlo justo después.`, 'Borrar', true))) return;
        await e.remove('mw_tasks', id); s.close();
        toast('Tarea borrada', { action: 'Deshacer', onAction: () => e.update('mw_tasks', id, { deleted_at: null }) });
      } }, icon('trash', 16), 'Borrar')));

  const s = sheet('Tarea', body, drawerOpts());
  requestAnimationFrame(() => { autosize({ target: title }); autosize({ target: notes }); });
  return s;
}

export function openEvent(id) {
  const m = app.model, e = m.engine;
  const e0 = m.event(id); if (!e0) return;
  const up = (patch) => e.update('mw_events', id, patch);
  const name = h('textarea', { class: 'td-title', rows: 1, 'aria-label': 'Nombre', oninput: autosize, onchange: (ev) => up({ name: ev.target.value.trim() || e0.name }) });
  name.value = e0.name;
  const body = h('div', { class: 'td' },
    h('div', { class: 'td-top' }, h('span', { class: 'ev-badge', style: { '--area': AREAS[e0.area]?.color } }, icon('cal', 18)), h('div', { class: 'min0 grow' }, name,
      h('p', { class: 'td-status muted' }, e0.fixed ? '📌 Fijo: el tutor nunca lo mueve' : 'Cita'))),
    row('cal', 'Fecha', h('div', { class: 'two' },
      h('input', { type: 'date', class: 'field', value: e0.date, 'aria-label': 'Fecha', onchange: (ev) => ev.target.value && up({ date: ev.target.value }) }),
      h('input', { type: 'date', class: 'field', value: e0.end_date || '', 'aria-label': 'Hasta', title: 'Hasta (varios días)', onchange: (ev) => up({ end_date: ev.target.value || null }) }))),
    row('clock', 'Hora', h('div', { class: 'two' },
      h('input', { type: 'time', class: 'field', step: 900, value: e0.time || '', 'aria-label': 'Hora', onchange: (ev) => up({ time: ev.target.value || null }) }),
      h('select', { class: 'field', 'aria-label': 'Duración', onchange: (ev) => up({ duration_min: +ev.target.value || null }) },
        DURS.map((d) => h('option', { value: d, selected: (e0.duration_min || 60) === d }, durLabel(d)))))),
    row('repeat', 'Repetir', h('select', { class: 'field', 'aria-label': 'Repetir', onchange: (ev) => up({ repeat: ev.target.value || null }) },
      REPEATS.map(([v, l]) => h('option', { value: v, selected: (e0.repeat || '') === v }, l)))),
    row('dot', 'Área', h('select', { class: 'field', 'aria-label': 'Área', onchange: (ev) => up({ area: ev.target.value }) },
      Object.entries(AREAS).map(([k, a]) => h('option', { value: k, selected: e0.area === k }, a.label)))),
    row('flag', 'Fijo', h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!e0.fixed, onchange: (ev) => up({ fixed: ev.target.checked }) }), h('span', {}, 'El tutor no lo puede mover'))),
    row('note', 'Notas', (() => { const n = h('textarea', { class: 'field notes', rows: 3, placeholder: 'Notas…', oninput: autosize, onchange: (ev) => up({ notes: ev.target.value }) }); n.value = e0.notes || ''; return n; })()),
    h('div', { class: 'td-foot' }, h('button', { class: 'btn ghost sm danger-t', onclick: async () => {
      if (!(await ask('¿Borrar cita?', `"${e0.name}" desaparecerá del calendario.${e0.repeat ? ' Se borran todas las repeticiones.' : ''}`, 'Borrar', true))) return;
      await e.remove('mw_events', id); s.close();
      toast('Cita borrada', { action: 'Deshacer', onAction: () => e.update('mw_events', id, { deleted_at: null }) });
    } }, icon('trash', 16), 'Borrar')));
  const s = sheet('Cita', body, drawerOpts());
  return s;
}

function row(ic, label, control) {
  return h('div', { class: 'td-row' }, h('span', { class: 'td-lbl' }, icon(ic, 16), label), h('div', { class: 'td-ctl' }, control));
}
function autosize(ev) { const el = ev.target; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
