// Consultas sobre los datos del motor (puras: sin DOM).
import { today, toMin, nowHM, mondayOf, addDays } from './ui.js';

const PRIO = { alta: 0, media: 1, baja: 2 };

export function makeModel(engine) {
  const L = (t) => engine.list(t);
  const m = {
    engine,
    tasks: () => L('mw_tasks'),
    events: () => L('mw_events'),
    projects: () => L('mw_projects').sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99)),
    milestones: (pid) => L('mw_milestones').filter((x) => x.project_id === pid).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    project: (id) => engine.get('mw_projects', id),
    inbox: () => L('mw_inbox').filter((x) => !x.processed_at).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),

    eventsOn(day) {
      return m.events()
        .filter((e) => e.date === day || (e.end_date && e.date <= day && e.end_date >= day))
        .sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
    },
    tasksOn(day) {
      return m.tasks().filter((t) => t.due_date === day)
        .sort((a, b) => (a.due_time || '99').localeCompare(b.due_time || '99') || (PRIO[a.prio] ?? 1) - (PRIO[b.prio] ?? 1));
    },
    overdue(day = today()) {
      return m.tasks().filter((t) => !t.done && t.due_date && t.due_date < day && t.status !== 'archived')
        .sort((a, b) => a.due_date.localeCompare(b.due_date));
    },
    undated() {
      return m.tasks().filter((t) => !t.done && !t.due_date && t.status !== 'archived' && t.status !== 'backlog');
    },

    // Bloque activo > tarea sin hora de hoy/atrasada por prioridad > siguiente bloque
    ahora(skip = new Set()) {
      const d = today(), now = toMin(nowHM());
      const open = m.tasksOn(d).filter((t) => !t.done && !skip.has(t.id));
      const started = open.filter((t) => t.due_time && toMin(t.due_time) <= now &&
        toMin(t.due_time) + (t.estimate_min || 60) > now);
      if (started.length) return { task: started[0], why: 'Bloque en curso' };
      const loose = [...open.filter((t) => !t.due_time), ...m.overdue(d).filter((t) => !skip.has(t.id))]
        .sort((a, b) => (PRIO[a.prio] ?? 1) - (PRIO[b.prio] ?? 1));
      if (loose.length) return { task: loose[0], why: loose[0].due_date < d ? 'Atrasada' : 'Para hoy' };
      const next = open.filter((t) => t.due_time && toMin(t.due_time) > now);
      if (next.length) return { task: next[0], why: 'Siguiente bloque · ' + next[0].due_time };
      return null;
    },

    missions(week = mondayOf(today())) {
      return L('mw_missions').filter((x) => x.week === week).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    },

    doneOn(day) {
      return m.tasks().filter((t) => t.done && t.done_at && localDay(t.done_at) === day).length;
    },
    // Racha: días seguidos con al menos 1 cosa hecha (hoy cuenta si ya hay algo).
    streak() {
      let d = today(), n = 0;
      if (!m.doneOn(d)) d = addDays(d, -1);
      while (m.doneOn(d) > 0 && n < 999) { n++; d = addDays(d, -1); }
      return n;
    },
  };
  return m;
}

export function localDay(isoTs) {
  const d = new Date(isoTs);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
