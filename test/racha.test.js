import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streakOf } from '../js/logic.js';

// 2026-12-18 viernes · 19 sábado · 20 domingo
const S = (...d) => new Set(d);

test('racha: hoy sin hacer aún no la rompe', () => {
  assert.equal(streakOf(S('2026-12-17', '2026-12-18'), '2026-12-18'), 2);
  assert.equal(streakOf(S('2026-12-16', '2026-12-17'), '2026-12-18'), 2);
});

test('racha: el fin de semana no la rompe (ni suma si no hay hechas)', () => {
  assert.equal(streakOf(S('2026-12-17', '2026-12-18'), '2026-12-20'), 2);
  assert.equal(streakOf(S('2026-12-17', '2026-12-18', '2026-12-19'), '2026-12-20'), 3);
});

test('racha: un día entre semana de respiro se perdona, dos seguidos la cortan', () => {
  assert.equal(streakOf(S('2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18'), '2026-12-18'), 4);
  assert.equal(streakOf(S('2026-12-14', '2026-12-17', '2026-12-18'), '2026-12-18'), 2);
  assert.equal(streakOf(S('2026-12-14', '2026-12-15', '2026-12-18'), '2026-12-18'), 1);
});

test('racha: sin nada hecho es 0', () => {
  assert.equal(streakOf(S(), '2026-12-20'), 0);
});
