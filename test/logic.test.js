import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listOf, projectHealth, projectProgress, dayLoad, layoutLanes, occursOn, nextAction, xpFor } from '../js/logic.js';

const TODAY = '2026-12-06';

test('cada tarea cae en una lista clara', () => {
  assert.equal(listOf({ list: 'inbox' }, TODAY), 'inbox');
  assert.equal(listOf({ list: 'someday' }, TODAY), 'someday');
  assert.equal(listOf({ due_date: TODAY }, TODAY), 'today');
  assert.equal(listOf({ due_date: '2026-12-01' }, TODAY), 'today'); // atrasada → aparece en Hoy
  assert.equal(listOf({ due_date: '2026-12-09' }, TODAY), 'upcoming');
  assert.equal(listOf({}, TODAY), 'anytime');
  assert.equal(listOf({ done: true, due_date: TODAY }, TODAY), 'logbook');
  assert.equal(listOf({ list: 'someday', due_date: '2026-12-09' }, TODAY), 'upcoming'); // fecha manda
});

test('progreso de proyecto = hitos (si hay) o tareas', () => {
  assert.equal(projectProgress([{ done: true }, { done: false }], []), 0.5);
  // hito abierto cuenta lo hecho de sus tareas, pero no llega al 100 % hasta cerrarlo (tope 0.95)
  assert.equal(projectProgress([{ id: 'a', done: false }, { id: 'b', done: false }],
    [{ milestone_id: 'a', done: true }, { milestone_id: 'a', done: true }, { milestone_id: 'b', done: false }]), 0.475);
  assert.equal(projectProgress([{ id: 'a', done: false }, { id: 'b', done: false }],
    [{ milestone_id: 'a', done: true }, { milestone_id: 'a', done: false }]), 0.25);
  assert.equal(projectProgress([], [{ done: true }, { done: true }, { done: false }, { done: false }]), 0.5);
  assert.equal(projectProgress([], []), 0);
});

test('salud del proyecto', () => {
  const p = { status: 'now', target_date: '2026-12-20' };
  assert.equal(projectHealth(p, [{ done: false, target_date: '2026-12-15' }], TODAY).key, 'ok');
  assert.equal(projectHealth(p, [{ done: false, target_date: '2026-12-01' }], TODAY).key, 'late');
  assert.equal(projectHealth({ ...p, target_date: '2026-12-01' }, [], TODAY).key, 'late');
  assert.equal(projectHealth(p, [{ done: false, target_date: '2026-12-08' }, { done: false, target_date: '2026-12-08' }], TODAY).key, 'risk');
  assert.equal(projectHealth({ status: 'paused' }, [], TODAY).key, 'paused');
  assert.equal(projectHealth({ status: 'done' }, [], TODAY).key, 'done');
  assert.equal(projectHealth({ status: 'now' }, [], TODAY).key, 'nodate');
});

test('carga del día: suma bloques y estimaciones, avisa si te pasas', () => {
  const tasks = [
    { due_date: TODAY, estimate_min: 120 }, { due_date: TODAY, estimate_min: 90, done: true },
    { due_date: TODAY }, // sin estimación = 30 min
    { due_date: '2026-12-07', estimate_min: 600 },
  ];
  const events = [{ date: TODAY, time: '13:00', duration_min: 60 }];
  const L = dayLoad(tasks, events, TODAY, { target: 600, max: 720 });
  assert.equal(L.planned, 120 + 90 + 30 + 60);
  assert.equal(L.done, 90);
  assert.equal(L.state, 'ok');
  assert.equal(dayLoad([{ due_date: TODAY, estimate_min: 800 }], [], TODAY, { target: 600, max: 720 }).state, 'over');
  assert.equal(dayLoad([{ due_date: TODAY, estimate_min: 200 }], [], TODAY, { target: 600, max: 720 }).state, 'light');
  // finde: poco trabajo no es "ligero", es lo normal
  const W = dayLoad([{ due_date: TODAY, estimate_min: 60 }], [], TODAY, { target: 180, max: 360, weekend: true });
  assert.equal(W.state, 'ok'); assert.equal(W.weekend, true);
});

test('bloques que se solapan van en carriles', () => {
  const items = [
    { id: 'a', start: 600, end: 720 }, { id: 'b', start: 660, end: 690 }, { id: 'c', start: 720, end: 780 },
  ];
  const out = Object.fromEntries(layoutLanes(items).map((x) => [x.id, x]));
  assert.equal(out.a.lane, 0); assert.equal(out.b.lane, 1); assert.equal(out.c.lane, 0);
  assert.equal(out.a.lanes, 2); assert.equal(out.b.lanes, 2); assert.equal(out.c.lanes, 1);
});

test('eventos repetidos aparecen los días que tocan', () => {
  assert.ok(occursOn({ date: '2026-12-01', repeat: 'daily' }, TODAY));
  assert.ok(!occursOn({ date: '2026-12-10', repeat: 'daily' }, TODAY));
  assert.ok(occursOn({ date: '2026-11-29', repeat: 'weekly' }, TODAY)); // domingo
  assert.ok(!occursOn({ date: '2026-11-30', repeat: 'weekly' }, TODAY));
  assert.ok(occursOn({ date: '2026-12-04', end_date: '2026-12-08' }, TODAY)); // multi-día
  assert.ok(occursOn({ date: '2026-12-01', repeat: 'weekdays' }, '2026-12-07'));
  assert.ok(!occursOn({ date: '2026-12-01', repeat: 'weekdays' }, TODAY));
  assert.ok(!occursOn({ date: '2026-12-01', repeat: 'daily', repeat_until: '2026-12-05' }, TODAY));
});

test('siguiente acción: primera tarea abierta del hito en curso', () => {
  const ms = [{ id: 'm1', done: true, position: 1 }, { id: 'm2', done: false, position: 2 }];
  const ts = [
    { id: 't1', milestone_id: 'm1', done: false },
    { id: 't2', milestone_id: 'm2', done: true },
    { id: 't3', milestone_id: 'm2', done: false, prio: 'baja' },
    { id: 't4', milestone_id: 'm2', done: false, prio: 'alta' },
  ];
  assert.equal(nextAction(ms, ts).id, 't4');
  assert.equal(nextAction([], [{ id: 'x', done: false }]).id, 'x');
  assert.equal(nextAction([], []), null);
});

test('XP discreto', () => {
  assert.equal(xpFor({ kind: 'task' }), 10);
  assert.equal(xpFor({ kind: 'task', estimate_min: 90 }), 25);
  assert.equal(xpFor({ kind: 'milestone' }), 50);
});
