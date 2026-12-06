// MONWORLD · captura en lenguaje natural (español).
// "Llamar a ASICS mañana 17:30 1h #asics !alta" → { title, date, time, duration, projectId, prio, ... }
// Devuelve también los trozos reconocidos (tokens) para resaltarlos y poder ignorarlos.

const A = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uú]', n: '[nñ]' };
const W = '(?![\\wáéíóúñ])'; // fin de palabra (incluye acentos)
const B = '(?<![\\wáéíóúñ])'; // inicio de palabra

const WEEKDAYS = [
  ['domingo'], ['lunes'], ['martes'], [`mi${A.e}rcoles`], ['jueves'], ['viernes'], [`s${A.a}bado`],
];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre|setiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTH_RE = MONTHS.map((m) => `(?:${m}|${m.slice(0, 3)})`).join('|');

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function monthIndex(word) {
  const w = norm(word).slice(0, 3);
  return ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'].indexOf(w === 'set' ? 'sep' : w);
}

// Expresiones de fecha: cada una devuelve una Date (día) o null.
function dateMatchers(now) {
  const today = addDays(now, 0);
  return [
    { re: `pasado ma${A.n}ana`, fn: () => addDays(today, 2) },
    { re: `ma${A.n}ana(?! (?:por|de) la)`, fn: () => addDays(today, 1) },
    { re: 'hoy', fn: () => today },
    { re: `(?:la )?(?:semana que viene|pr${A.o}xima semana)`, fn: () => addDays(today, ((8 - today.getDay()) % 7) || 7) },
    { re: `en (\\d{1,3}) d${A.i}as?`, fn: (m) => addDays(today, +m[1]) },
    { re: `(?:el |este |el pr${A.o}ximo )?(${WEEKDAYS.map((w) => w[0]).join('|')})`, fn: (m) => {
      const idx = WEEKDAYS.findIndex((w) => new RegExp(`^${w[0]}$`, 'i').test(m[1]));
      return addDays(today, ((idx - today.getDay() + 7) % 7) || 7);
    } },
    { re: '(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?', fn: (m) => {
      let y = m[3] ? +m[3] : today.getFullYear(); if (y < 100) y += 2000;
      const d = new Date(y, +m[2] - 1, +m[1]);
      if (!m[3] && d < today) d.setFullYear(y + 1);
      return d.getDate() === +m[1] ? d : null;
    } },
    { re: `(?:el )?(\\d{1,2})(?: de)? (${MONTH_RE})`, fn: (m) => {
      const mi = monthIndex(m[2]); if (mi < 0) return null;
      const d = new Date(today.getFullYear(), mi, +m[1]);
      if (d < today) d.setFullYear(d.getFullYear() + 1);
      return d;
    } },
    { re: 'el (\\d{1,2})', fn: (m) => {
      const n = +m[1]; if (n < 1 || n > 31) return null;
      const d = new Date(today.getFullYear(), today.getMonth(), n);
      if (d < today) d.setMonth(d.getMonth() + 1);
      return d;
    } },
  ];
}

export function parseCapture(input, { now = new Date(), projects = [], ignore = [] } = {}) {
  const text = input;
  const taken = [];
  const tokens = [];
  const out = { title: '', kind: 'task', date: null, time: null, duration: null, deadline: null,
    projectId: null, area: null, prio: null, list: null, tokens };

  const free = (s, e) => !taken.some(([a, b]) => s < b && e > a);
  // Busca el primer match libre de `re` (string) con límites de palabra.
  function take(re, kind, onMatch, { bound = true } = {}) {
    const rx = new RegExp((bound ? B : '') + '(?:' + re + ')' + (bound ? W : ''), 'giu');
    let m;
    while ((m = rx.exec(text))) {
      const s = m.index, e = s + m[0].length;
      if (!m[0] || !free(s, e)) continue;
      if (ignore.some((ig) => norm(ig) === norm(m[0].trim()))) continue;
      const val = onMatch(m);
      if (val === false) continue;
      taken.push([s, e]);
      tokens.push({ kind, text: m[0].trim(), start: s, end: e });
      return m;
    }
    return null;
  }

  // 1. Tipo: cita / evento al principio
  take('^(?:cita|evento)\\s*:?', 'kind', () => { out.kind = 'event'; }, { bound: false });

  // 2. Algún día / idea
  take(`^(?:💡\\s*|idea\\s*:?)`, 'list', () => { out.list = 'someday'; }, { bound: false });
  take(`alg${A.u}n d${A.i}a`, 'list', () => { out.list = 'someday'; });

  // 3. Proyecto #nombre
  take('#([\\wáéíóúñ-]+)', 'project', (m) => {
    const q = norm(m[1]);
    const p = projects.find((x) => norm(x.name).split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) ||
      projects.find((x) => norm(x.name).includes(q));
    if (!p) return false;
    out.projectId = p.id;
  }, { bound: false });

  // 4. Área @clientes / @monart / @vida
  take('@(clientes|monart|vida)', 'area', (m) => { out.area = m[1].toLowerCase(); }, { bound: false });

  // 5. Prioridad
  take('!!|!alta|!media|!baja|!(?=\\s|$)', 'prio', (m) => {
    out.prio = m[0] === '!!' || m[0] === '!' || m[0] === '!alta' ? 'alta' : m[0].slice(1);
  }, { bound: false });
  take('urgente', 'prio', () => { out.prio = 'alta'; });

  // 6. Hora explícita (antes que la fecha para no confundir "el 9" con "a las 9")
  const setTime = (h, mi = 0) => { if (h > 23 || mi > 59) return false; out.time = pad(h) + ':' + pad(mi); };
  take('(?:a las |sobre las |a la )?(\\d{1,2}):(\\d{2})(?:h)?', 'time', (m) => setTime(+m[1], +m[2]));
  if (!out.time) take(`a (?:las|la) (\\d{1,2})(?: y (media|cuarto))?(?: de la (ma${A.n}ana|tarde|noche)| \\(?(am|pm)\\)?)?`, 'time', (m) => {
    let h = +m[1]; const per = m[3] && norm(m[3]); const ap = m[4];
    if ((per === 'tarde' || per === 'noche' || ap === 'pm') && h < 12) h += 12;
    return setTime(h, m[2] === 'media' ? 30 : m[2] === 'cuarto' ? 15 : 0);
  });
  if (!out.time) take('(\\d{1,2})\\s?(am|pm)', 'time', (m) => {
    let h = +m[1]; if (m[2] === 'pm' && h < 12) h += 12; if (m[2] === 'am' && h === 12) h = 0; return setTime(h);
  });

  // 7. Duración ("2h", "30min", "1h30", "1,5h", "durante 45 min"). "18h" (≥7, sin "durante") se toma como hora.
  take('(durante )?(\\d+(?:[.,]\\d+)?)\\s?(h|horas?)(?:\\s?(\\d{1,2})(?:\\s?min)?)?', 'duration', (m) => {
    const n = parseFloat(m[2].replace(',', '.'));
    if (!m[1] && !m[4] && Number.isInteger(n) && n >= 7 && !out.time) { return setTime(n); }
    if (n > 12) return false;
    out.duration = Math.round(n * 60) + (m[4] ? +m[4] : 0);
  });
  if (!out.duration) take('(?:durante )?(\\d{1,3})\\s?(?:min|minutos|mins|m)', 'duration', (m) => { out.duration = +m[1]; });
  // corrige el token de "18h" que acabó como hora
  for (const t of tokens) if (t.kind === 'duration' && !out.duration && out.time) t.kind = 'time';

  // 8. Fecha límite: "antes del viernes", "para el 12", "hasta el 3 de enero"
  for (const dm of dateMatchers(now)) {
    if (out.deadline) break;
    take(`(?:antes del?|para el|hasta el)\\s+(?:${dm.re.replace(/^\(\?:el \|este \|el pr.*?\)\?/, '')})`, 'deadline', (m) => {
      const sub = new RegExp(dm.re, 'iu').exec(m[0].replace(/^(antes del?|para el|hasta el)\s+/i, ''));
      const d = sub && dm.fn(sub); if (!d) return false; out.deadline = iso(d);
    });
  }

  // 9. Fecha
  for (const dm of dateMatchers(now)) {
    if (out.date) break;
    take(dm.re, 'date', (m) => { const d = dm.fn(m); if (!d) return false; out.date = iso(d); });
  }

  // Hora sin fecha → hoy si aún no ha pasado, si no mañana
  if (out.time && !out.date) {
    const [h, mi] = out.time.split(':').map(Number);
    const later = h * 60 + mi > now.getHours() * 60 + now.getMinutes();
    out.date = iso(later ? now : addDays(now, 1));
  }

  // Título = texto sin los trozos reconocidos
  let title = '', last = 0;
  for (const [s, e] of [...taken].sort((a, b) => a[0] - b[0])) { title += text.slice(last, s) + ' '; last = e; }
  title += text.slice(last);
  title = title.replace(/\s+/g, ' ').trim()
    .replace(/(?:\s|^)(?:el|la|a|para|de|del|y|,)$/iu, '').trim()
    .replace(/^(?:el|la|de|,|:)\s+/iu, '').trim();
  if (out.kind === 'event' || /^[a-záéíóúñ]/.test(title) && tokens.some((t) => t.kind === 'kind'))
    title = title.charAt(0).toUpperCase() + title.slice(1);
  out.title = title;
  tokens.sort((a, b) => a.start - b.start);
  return out;
}
