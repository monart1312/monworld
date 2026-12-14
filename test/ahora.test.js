import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickAhora, postponePatch } from '../js/logic.js';

const D = '2026-12-13';
const T = (id, o = {}) => ({ id, name: id, due_date: D, ...o });

test('AHORA: en curso > hora pasada > sin hora/atrasada > siguiente', () => {
  const open = [T('a', { due_time: '09:00', estimate_min: 30 }), T('b', { due_time: '11:00', estimate_min: 60 }), T('c'), T('d', { due_time: '18:00' })];
  assert.equal(pickAhora(open, [], 11 * 60 + 10).task.id, 'b');
  assert.equal(pickAhora(open, [], 11 * 60 + 10).why, 'En curso');
  assert.equal(pickAhora(open, [], 12 * 60 + 30).task.id, 'a');
  assert.equal(pickAhora(open, [], 12 * 60 + 30).late, true);
  assert.equal(pickAhora([T('c'), T('d', { due_time: '18:00' })], [], 12 * 60).task.id, 'c');
  assert.equal(pickAhora([T('d', { due_time: '18:00' })], [], 12 * 60).why, 'Siguiente · 18:00');
});

test('AHORA: atrasada de otro día se marca como movible', () => {
  const r = pickAhora([], [T('x', { due_date: '2026-12-10' })], 600);
  assert.equal(r.task.id, 'x');
  assert.equal(r.why, 'Atrasada');
  assert.equal(r.late, true);
});

test('AHORA: «Otra» recorre todas y vuelve al principio (nunca dice «nada pendiente» si hay tareas)', () => {
  const open = [T('c', { prio: 'alta' }), T('e')];
  assert.equal(pickAhora(open, [], 600, new Set(['c'])).task.id, 'e');
  const r = pickAhora(open, [], 600, new Set(['c', 'e']));
  assert.ok(r, 'con todo saltado sigue habiendo propuesta');
  assert.equal(r.task.id, 'c');
  assert.equal(r.wrapped, true);
  assert.equal(pickAhora([], [], 600, new Set()), null);
});

test('«Mañana» desde AHORA: mueve a mañana en hora local y conserva la hora', () => {
  assert.deepEqual(postponePatch(T('a', { due_time: '11:00' }), D), { due_date: '2026-12-14', list: null });
  assert.deepEqual(postponePatch(T('a'), '2026-12-31'), { due_date: '2027-01-01', list: null });
});
