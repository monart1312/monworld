// Consultas sobre los datos del motor. La lógica pura vive en logic.js (testeada).
import { today, toMin, nowHM, mondayOf, addDays } from './ui.js';
import { listOf, projectHealth, projectProgress, nextAction, occursOn, dayLoad, prioRank, levelFor, xpFor } from './logic.js';

export function makeModel(engine) {
  const L = (t) => engine.list(t);
  const byPrio = (a, b) => prioRank(a) - prioRank(b);
  const m = {
    engine,
    settings: (id) => engine.get('mw_settings', id)?.value,
    tasks: () => L('mw_tasks'),
    events: () => L('mw_events'),
    task: (id) => engine.get('mw_tasks', id),
    event: (id) => engine.get('mw_events', id),
    projects: () => L('mw_projects').sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99)),
    project: (id) => engine.get('mw_projects', id),
    milestones: (pid) => L('mw_milestones').filter((x) => x.project_id === pid).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    milestone: (id) => engine.get('mw_milestones', id),
    projectTasks: (pid) => m.tasks().filter((t) => t.project_id === pid),

    // ---- listas ----
    list(name, d = today()) {
      const pausedIds = new Set(m.projects().filter((p) => p.status === 'paused').map((p) => p.id));
      const all = m.tasks().filter((t) => listOf(t, d) === name);
      if (name === 'anytime') return all.filter((t) => !pausedIds.has(t.project_id)).sort((a, b) => (b.started ? 1 : 0) - (a.started ? 1 : 0) || byPrio(a, b));
      if (name === 'someday') return [...all, ...m.tasks().filter((t) => listOf(t, d) === 'anytime' && pausedIds.has(t.project_id))];
      if (name === 'upcoming') return all.sort((a, b) => a.due_date.localeCompare(b.due_date) || (a.due_time || '99').localeCompare(b.due_time || '99'));
      if (name === 'logbook') return all.sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));
      if (name === 'inbox') return all.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
      return all;
    },
    counts(d = today()) {
      const c = { inbox: 0, today: 0, upcoming: 0, anytime: 0, someday: 0, overdue: 0 };
      for (const t of m.tasks()) { const l = listOf(t, d); if (l in c) c[l]++; if (l === 'today' && t.due_date < d) c.overdue++; }
      return c;
    },

    // ---- día ----
    eventsOn(day) {
      return m.events().filter((e) => occursOn(e, day))
        .sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
    },
    tasksOn(day) {
      return m.tasks().filter((t) => t.due_date === day)
        .sort((a, b) => (a.due_time || '99').localeCompare(b.due_time || '99') || byPrio(a, b));
    },
    overdue(d = today()) {
      return m.tasks().filter((t) => !t.done && t.due_date && t.due_date < d).sort((a, b) => a.due_date.localeCompare(b.due_date));
    },
    load(day) {
      const tg = m.settings('prefs') || {};
      // Sábado y domingo: poco trabajo, salvo finde de trabajo acordado (weekend_work:<fecha>)
      const wd = new Date(day + 'T12:00').getDay();
      if (wd === 0 || wd === 6) {
        const agreed = m.settings('weekend_work:' + day)?.minutes;
        return dayLoad(m.tasks(), m.events(), day, { target: agreed || 180, max: agreed ? Math.round(agreed * 1.2) : 360, weekend: !agreed });
      }
      return dayLoad(m.tasks(), m.events(), day, { target: tg.target_min || 600, max: tg.max_min || 720 });
    },
    ahora(skip = new Set()) {
      const d = today(), now = toMin(nowHM());
      const open = m.tasksOn(d).filter((t) => !t.done && !skip.has(t.id));
      const started = open.filter((t) => t.due_time && toMin(t.due_time) <= now && toMin(t.due_time) + (t.estimate_min || 30) > now);
      if (started.length) return { task: started[0], why: 'En curso' };
      const late = open.filter((t) => t.due_time && toMin(t.due_time) + (t.estimate_min || 30) <= now);
      const loose = [...open.filter((t) => !t.due_time), ...m.overdue(d).filter((t) => !skip.has(t.id))].sort(byPrio);
      if (late.length) return { task: late[0], why: 'Se te ha pasado la hora' };
      if (loose.length) return { task: loose[0], why: loose[0].due_date < d ? 'Atrasada' : 'Para hoy' };
      const next = open.filter((t) => t.due_time && toMin(t.due_time) > now);
      if (next.length) return { task: next[0], why: 'Siguiente · ' + next[0].due_time };
      return null;
    },

    // ---- proyectos ----
    health: (p) => projectHealth(p, m.milestones(p.id), today()),
    progress: (p) => projectProgress(m.milestones(p.id), m.projectTasks(p.id)),
    nextAction: (p) => nextAction(m.milestones(p.id), m.projectTasks(p.id)),
    currentMilestone: (p) => m.milestones(p.id).find((x) => !x.done) || null,

    // ---- semana / juego ----
    missions: (week = mondayOf(today())) => L('mw_missions').filter((x) => x.week === week).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
    doneOn: (day) => m.tasks().filter((t) => t.done && t.done_at && localDay(t.done_at) === day),
    streak() {
      let d = today(), n = 0;
      if (!m.doneOn(d).length) d = addDays(d, -1);
      while (m.doneOn(d).length && n < 999) { n++; d = addDays(d, -1); }
      return n;
    },
    xp() { return m.settings('game')?.xp || 0; },
    level() { return levelFor(m.xp()); },
    async addXp(item) {
      const g = m.settings('game') || {};
      const xp = (g.xp || 0) + xpFor(item);
      const row = engine.get('mw_settings', 'game');
      if (row) await engine.update('mw_settings', 'game', { value: { ...g, xp } });
      else await engine.create('mw_settings', { id: 'game', value: { xp } });
    },
  };
  return m;
}

export function localDay(isoTs) {
  const d = new Date(isoTs);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
