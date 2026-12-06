// Captura rápida en lenguaje natural: escribes como hablas y se resalta lo que entiende.
import { h, icon, sheet, toast, relDate, AREAS, fmtMin } from '../ui.js';
import { parseCapture } from '../nlp.js';
import { app } from '../app.js';

const KIND_LABEL = { date: 'Fecha', time: 'Hora', duration: 'Duración', project: 'Proyecto', area: 'Área', prio: 'Prioridad', deadline: 'Límite', list: 'Algún día', kind: 'Cita' };

export function openCapture(preset = {}) {
  const m = app.model;
  let ignore = [];
  let forceKind = preset.kind || null;
  const projects = m.projects().filter((p) => p.status !== 'done');

  const input = h('textarea', { class: 'cap-input', rows: 1, 'aria-label': 'Qué quieres apuntar',
    placeholder: preset.time ? `Algo a las ${preset.time}…` : 'Ej: Llamar a ASICS mañana 17:30 1h #bingo !alta' });
  const mirror = h('div', { class: 'cap-mirror', 'aria-hidden': 'true' });
  const chips = h('div', { class: 'cap-chips', 'aria-live': 'polite' });
  const kindSeg = h('div', { class: 'seg sm' },
    [['task', 'Tarea'], ['event', 'Cita']].map(([v, l]) => h('button', { type: 'button', class: 'seg-btn', 'data-k': v, onclick: () => { forceKind = v; draw(); } }, l)));
  const help = h('details', { class: 'cap-help' }, h('summary', {}, 'Cómo escribir'),
    h('ul', {},
      h('li', {}, h('b', {}, 'mañana, viernes, el 12, 15 enero, en 3 días'), ' → fecha'),
      h('li', {}, h('b', {}, '17:30, a las 5 de la tarde'), ' → hora'),
      h('li', {}, h('b', {}, '1h, 30min, 1h30'), ' → duración'),
      h('li', {}, h('b', {}, '#bingo'), ' → proyecto · ', h('b', {}, '@vida'), ' → área · ', h('b', {}, '!alta'), ' → prioridad'),
      h('li', {}, h('b', {}, 'antes del viernes'), ' → fecha límite · ', h('b', {}, 'cita …'), ' → cita'),
      h('li', {}, h('b', {}, '💡 o "idea:"'), ' → Algún día (no entra en el plan)')));

  let parsed = null;
  function draw() {
    const text = input.value;
    parsed = parseCapture(text, { projects, ignore });
    if (!parsed.date && preset.date && !parsed.list) parsed.date = preset.date;
    if (!parsed.time && preset.time) parsed.time = preset.time;
    if (!parsed.projectId && preset.project_id) parsed.projectId = preset.project_id;
    const kind = forceKind || parsed.kind;
    kindSeg.querySelectorAll('.seg-btn').forEach((b) => { b.classList.toggle('on', b.dataset.k === kind); b.setAttribute('aria-pressed', String(b.dataset.k === kind)); });
    // espejo con resaltado
    const parts = []; let last = 0;
    for (const t of parsed.tokens) { parts.push(text.slice(last, t.start), h('mark', { class: 'tok ' + t.kind }, text.slice(t.start, t.end))); last = t.end; }
    parts.push(text.slice(last) + ' ');
    mirror.replaceChildren(...parts);
    // chips de lo entendido (tocar = ignorar)
    const p = parsed.projectId && m.project(parsed.projectId);
    const view = [
      parsed.date && ['date', relDate(parsed.date)], parsed.time && ['time', parsed.time],
      parsed.duration && ['duration', fmtMin(parsed.duration)], p && ['project', p.name],
      parsed.area && ['area', AREAS[parsed.area].label], parsed.prio && ['prio', parsed.prio],
      parsed.deadline && ['deadline', relDate(parsed.deadline)], parsed.list === 'someday' && ['list', '💡'],
    ].filter(Boolean);
    chips.replaceChildren(...view.map(([k, v]) => {
      const tok = parsed.tokens.find((t) => t.kind === k || (k === 'list' && t.kind === 'list'));
      return h('button', { type: 'button', class: 'cchip ' + k, title: tok ? 'Tocar para no interpretarlo' : '',
        onclick: () => { if (tok) { ignore.push(tok.text); draw(); input.focus(); } } },
        h('span', { class: 'cchip-k' }, KIND_LABEL[k]), v, tok && icon('close', 12));
    }), ...(view.length ? [] : [h('span', { class: 'muted sm' }, preset.date ? `Se apuntará para ${relDate(preset.date).toLowerCase()}${preset.time ? ' a las ' + preset.time : ''}` : 'Sin fecha → va a la bandeja')]));
    input.style.height = 'auto'; input.style.height = input.scrollHeight + 'px';
  }
  input.addEventListener('input', () => { ignore = ignore.filter((w) => input.value.toLowerCase().includes(w.toLowerCase())); draw(); });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); save().then((ok) => ok !== false && s.close()); } });

  async function save() {
    if (!parsed || !parsed.title.trim()) { input.focus(); return false; }
    const e = m.engine, kind = forceKind || parsed.kind;
    const p = parsed.projectId && m.project(parsed.projectId);
    const area = parsed.area || p?.area || preset.area || 'clientes';
    if (kind === 'event') {
      await e.create('mw_events', { name: parsed.title, date: parsed.date || preset.date || new Date().toISOString().slice(0, 10), time: parsed.time || null, duration_min: parsed.duration || (parsed.time ? 60 : null), area, created_at: new Date().toISOString() });
      toast(`Cita creada · ${relDate(parsed.date || preset.date)}${parsed.time ? ' ' + parsed.time : ''}`);
    } else {
      const list = parsed.list || (parsed.date ? null : (preset.list || 'inbox'));
      await e.create('mw_tasks', { name: parsed.title, area, prio: parsed.prio || 'media', due_date: parsed.date || null, due_time: parsed.time || null,
        estimate_min: parsed.duration || null, deadline: parsed.deadline || null, project_id: parsed.projectId || null, milestone_id: preset.milestone_id || null,
        list, idea: parsed.list === 'someday' || undefined, created_at: new Date().toISOString() });
      toast(parsed.date ? `Apuntado · ${relDate(parsed.date)}${parsed.time ? ' ' + parsed.time : ''}` : list === 'someday' ? 'Idea guardada en Algún día' : 'En la bandeja');
    }
  }

  const s = sheet(preset.title || 'Capturar', h('div', { class: 'cap' },
    h('div', { class: 'cap-field' }, mirror, input), chips,
    h('div', { class: 'cap-bar' }, kindSeg, help)), {
    actions: [{ label: 'Añadir', kind: 'primary', run: save }],
  });
  s.el.classList.add('capture');
  draw();
}
