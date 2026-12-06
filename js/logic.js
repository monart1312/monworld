// MONWORLD · reglas de negocio puras (sin DOM, testeadas).

const PRIO = { alta: 0, media: 1, baja: 2 };
export const prioRank = (t) => PRIO[t?.prio] ?? 1;

const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayDiff = (a, b) => Math.round((parse(a) - parse(b)) / 86400000);

// ---------- listas (sistema Things) ----------
// inbox · today (incluye atrasadas) · upcoming (con fecha futura) · anytime · someday · logbook
export function listOf(t, today) {
  if (t.done) return 'logbook';
  if (t.due_date) return t.due_date <= today ? 'today' : 'upcoming';
  if (t.list === 'inbox') return 'inbox';
  if (t.list === 'someday') return 'someday';
  return 'anytime';
}

// ---------- proyectos ----------
export function projectProgress(milestones, tasks) {
  if (milestones.length) {
    // Un hito hecho = 1; uno abierto aporta la fracción de sus tareas hechas (sin llegar a 1)
    const sum = milestones.reduce((s, m) => {
      if (m.done) return s + 1;
      const mt = tasks.filter((t) => t.milestone_id === m.id);
      return s + (mt.length ? Math.min(0.95, mt.filter((t) => t.done).length / mt.length) : 0);
    }, 0);
    return sum / milestones.length;
  }
  if (!tasks.length) return 0;
  return tasks.filter((x) => x.done).length / tasks.length;
}

const msDate = (m) => m.target_date || (m.target_week ? addDaysISO(m.target_week, 6) : null);
export function addDaysISO(s, n) {
  const d = parse(s); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export const HEALTH = {
  ok: { key: 'ok', label: 'En camino', color: 'var(--ok)' },
  risk: { key: 'risk', label: 'En riesgo', color: 'var(--warn)' },
  late: { key: 'late', label: 'Retrasado', color: 'var(--coral)' },
  paused: { key: 'paused', label: 'En pausa', color: 'var(--muted)' },
  done: { key: 'done', label: 'Terminado', color: 'var(--acid)' },
  nodate: { key: 'nodate', label: 'Sin fecha', color: 'var(--muted)' },
};

export function projectHealth(p, milestones, today) {
  if (p.status === 'done') return HEALTH.done;
  if (p.status === 'paused') return HEALTH.paused;
  const open = milestones.filter((m) => !m.done);
  if (p.target_date && p.target_date < today && (open.length || !milestones.length)) return HEALTH.late;
  if (open.some((m) => msDate(m) && msDate(m) < today)) return HEALTH.late;
  const soon = open.filter((m) => msDate(m) && dayDiff(msDate(m), today) <= 3);
  if (soon.length >= 2) return HEALTH.risk;
  if (p.target_date && open.length > Math.max(1, Math.ceil(dayDiff(p.target_date, today) / 7) + 1)) return HEALTH.risk;
  if (!p.target_date && !open.some(msDate)) return HEALTH.nodate;
  return HEALTH.ok;
}

export function nextAction(milestones, tasks) {
  const ms = [...milestones].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const cur = ms.find((m) => !m.done);
  const pool = tasks.filter((t) => !t.done && (!cur || t.milestone_id === cur.id));
  const pick = (pool.length ? pool : tasks.filter((t) => !t.done))
    .sort((a, b) => prioRank(a) - prioRank(b) || (a.due_date || '9').localeCompare(b.due_date || '9'));
  return pick[0] || null;
}

// ---------- calendario ----------
export function occursOn(e, day) {
  if (e.repeat_until && day > e.repeat_until) return false;
  if (day < e.date) return false;
  if (e.end_date && !e.repeat) return day <= e.end_date;
  switch (e.repeat) {
    case 'daily': return true;
    case 'weekdays': { const wd = parse(day).getDay(); return wd >= 1 && wd <= 5; }
    case 'weekly': return dayDiff(day, e.date) % 7 === 0;
    case 'monthly': return parse(day).getDate() === parse(e.date).getDate();
    default: return day === e.date;
  }
}

// Reparte bloques solapados en carriles (como Google Calendar).
export function layoutLanes(items) {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = []; let cluster = []; let clusterEnd = -1;
  const flush = () => {
    const lanesEnd = [];
    for (const it of cluster) {
      let lane = lanesEnd.findIndex((end) => end <= it.start);
      if (lane < 0) { lane = lanesEnd.length; lanesEnd.push(it.end); } else lanesEnd[lane] = it.end;
      it.lane = lane;
    }
    for (const it of cluster) { it.lanes = lanesEnd.length; out.push(it); }
    cluster = [];
  };
  for (const it of sorted) {
    const x = { ...it };
    if (cluster.length && x.start >= clusterEnd) flush();
    cluster.push(x); clusterEnd = Math.max(clusterEnd, x.end);
  }
  if (cluster.length) flush();
  return out;
}

// ---------- carga del día ----------
export const DEFAULT_TASK_MIN = 30;
export function dayLoad(tasks, events, day, { target = 600, max = 720, weekend = false } = {}) {
  const ts = tasks.filter((t) => t.due_date === day);
  let planned = 0, done = 0;
  for (const t of ts) { const m = t.estimate_min || DEFAULT_TASK_MIN; planned += m; if (t.done) done += m; }
  for (const e of events) if (e.time && (e.duration_min || 0) > 0 && occursOn(e, day) && !e.free) planned += e.duration_min;
  const state = planned > max ? 'over' : planned < target * 0.5 ? 'light' : 'ok';
  return { planned, done, target, max, state: weekend && state === 'light' ? 'ok' : state, weekend };
}

// ---------- juego discreto ----------
export function xpFor(x) {
  if (x.kind === 'milestone') return 50;
  return (x.estimate_min || 0) >= 60 ? 25 : 10;
}
export function levelFor(xp) {
  const lvl = Math.floor(Math.sqrt(xp / 100)) + 1;
  const cur = (lvl - 1) ** 2 * 100, next = lvl ** 2 * 100;
  return { lvl, pct: (xp - cur) / (next - cur), toNext: next - xp };
}
