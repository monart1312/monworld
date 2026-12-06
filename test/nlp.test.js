import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCapture } from '../js/nlp.js';

// Referencia fija: domingo 6 dic 2026, 10:00
const NOW = new Date(2026, 11, 6, 10, 0);
const P = (s, ctx) => parseCapture(s, { now: NOW, projects: [
  { id: 'p1', name: 'ASICS · spot running 3D' }, { id: 'p2', name: 'Animaciones para el portfolio' }], ...ctx });

test('texto sin nada especial: solo título', () => {
  const r = P('Comprar pienso');
  assert.equal(r.title, 'Comprar pienso');
  assert.equal(r.date, null);
});

test('hoy / mañana / pasado mañana', () => {
  assert.equal(P('Llamar hoy').date, '2026-12-06');
  assert.equal(P('Llamar mañana').date, '2026-12-07');
  assert.equal(P('Llamar pasado mañana').date, '2026-12-08');
  assert.equal(P('Llamar manana').date, '2026-12-07');
});

test('días de la semana → el próximo (nunca hoy)', () => {
  assert.equal(P('Render el lunes').date, '2026-12-07');
  assert.equal(P('Render viernes').date, '2026-12-11');
  assert.equal(P('Render domingo').date, '2026-12-13');
  assert.equal(P('Render el miércoles').date, '2026-12-09');
});

test('fechas numéricas y con mes', () => {
  assert.equal(P('Entrega 12/12').date, '2026-12-12');
  assert.equal(P('Entrega el 20').date, '2026-12-20');
  assert.equal(P('Entrega el 3').date, '2027-01-03'); // ya pasó este mes
  assert.equal(P('Entrega 15 enero').date, '2027-01-15');
  assert.equal(P('Entrega el 2 de febrero').date, '2027-02-02');
});

test('en N días / semana que viene', () => {
  assert.equal(P('Revisar en 3 días').date, '2026-12-09');
  assert.equal(P('Revisar la semana que viene').date, '2026-12-07');
  assert.equal(P('Revisar próxima semana').date, '2026-12-07');
});

test('horas', () => {
  assert.equal(P('Llamada 17:30').time, '17:30');
  assert.equal(P('Llamada a las 9').time, '09:00');
  assert.equal(P('Llamada a las 5 de la tarde').time, '17:00');
  assert.equal(P('Llamada 5pm').time, '17:00');
  assert.equal(P('Llamada 18h').time, '18:00');
  assert.equal(P('Llamada a las 9:15').time, '09:15');
});

test('hora sin fecha → hoy si aún no ha pasado, si no mañana', () => {
  assert.equal(P('Llamada 17:30').date, '2026-12-06');
  assert.equal(P('Llamada 8:00').date, '2026-12-07');
});

test('duración', () => {
  assert.equal(P('Modelar 2h').duration, 120);
  assert.equal(P('Modelar 30min').duration, 30);
  assert.equal(P('Modelar 1h30').duration, 90);
  assert.equal(P('Modelar 1,5h').duration, 90);
  assert.equal(P('Modelar durante 45 min').duration, 45);
});

test('proyecto con # (búsqueda flexible)', () => {
  const r = P('Shading zapatilla #asics');
  assert.equal(r.projectId, 'p1');
  assert.equal(r.title, 'Shading zapatilla');
  assert.equal(P('Loop globo #portfolio').projectId, 'p2');
});

test('prioridad', () => {
  assert.equal(P('Factura !alta').prio, 'alta');
  assert.equal(P('Factura !!').prio, 'alta');
  assert.equal(P('Factura !baja').prio, 'baja');
  assert.equal(P('Factura urgente').prio, 'alta');
});

test('área con @', () => {
  assert.equal(P('Pasear @vida').area, 'vida');
  assert.equal(P('Llamada @clientes').area, 'clientes');
  assert.equal(P('Reel @monart').area, 'monart');
});

test('fecha límite con "antes del" / "para el"', () => {
  const r = P('Entregar portada antes del viernes');
  assert.equal(r.deadline, '2026-12-11');
  assert.equal(r.date, null);
});

test('cita / evento', () => {
  const r = P('Cita dentista jueves 10:00');
  assert.equal(r.kind, 'event');
  assert.equal(r.date, '2026-12-10');
  assert.equal(r.time, '10:00');
  assert.equal(r.title, 'Dentista');
});

test('algún día / idea', () => {
  assert.equal(P('Algún día aprender Houdini').list, 'someday');
  assert.equal(P('💡 FOOH navideño').list, 'someday');
  assert.equal(P('idea: bola gigante').list, 'someday');
});

test('ejemplo completo', () => {
  const r = P('Llamar a ASICS mañana 17:30 1h #asics !alta');
  assert.deepEqual(
    { t: r.title, d: r.date, h: r.time, m: r.duration, p: r.projectId, pr: r.prio },
    { t: 'Llamar a ASICS', d: '2026-12-07', h: '17:30', m: 60, p: 'p1', pr: 'alta' });
});

test('devuelve los trozos reconocidos para resaltarlos', () => {
  const r = P('Llamar mañana 17:30');
  const kinds = r.tokens.map((t) => t.kind).sort();
  assert.deepEqual(kinds, ['date', 'time']);
  assert.equal(r.tokens.find((t) => t.kind === 'date').text, 'mañana');
});

test('se puede ignorar un trozo reconocido', () => {
  const r = parseCapture('Informe mensual mañana', { now: NOW, ignore: ['mañana'] });
  assert.equal(r.date, null);
  assert.equal(r.title, 'Informe mensual mañana');
});

test('no confunde números del título con fechas', () => {
  assert.equal(P('Comprar 3 cables').date, null);
  assert.equal(P('Render 4K del plano 2').date, null);
});
