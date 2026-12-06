import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeServer, memoryStorage } from '../js/demo-remote.js';
import { SyncEngine } from '../js/sync.js';

const TABLES = ['mw_tasks'];
const mk = (server, storage = memoryStorage()) =>
  new SyncEngine({ remote: server.client(), storage, tables: TABLES, retryMs: 0 });

test('un cambio local se ve al instante y entra en la cola', async () => {
  const s = createFakeServer();
  const a = mk(s); await a.init();
  await a.create('mw_tasks', { id: 't1', name: 'Render' });
  assert.equal(a.get('mw_tasks', 't1').name, 'Render');
  assert.equal(a.pending(), 1);
});

test('flush sube al servidor, vacía la cola y adopta updated_at del servidor', async () => {
  const s = createFakeServer();
  const a = mk(s); await a.init();
  await a.create('mw_tasks', { id: 't1', name: 'Render' });
  await a.flush();
  assert.equal(a.pending(), 0);
  assert.equal(s.row('mw_tasks', 't1').name, 'Render');
  assert.equal(a.get('mw_tasks', 't1').updated_at, s.row('mw_tasks', 't1').updated_at);
});

test('sin conexión no se pierde nada, ni recargando la app', async () => {
  const s = createFakeServer();
  const storage = memoryStorage();
  const remote = s.client(); remote.setOnline(false);
  const a = new SyncEngine({ remote, storage, tables: TABLES, retryMs: 0 });
  await a.init();
  await a.create('mw_tasks', { id: 't1', name: 'Offline' });
  await a.flush();
  assert.equal(a.pending(), 1);
  // "recarga": motor nuevo con el mismo almacenamiento
  const b = mk(s, storage); await b.init();
  assert.equal(b.get('mw_tasks', 't1').name, 'Offline');
  await b.flush();
  assert.equal(s.row('mw_tasks', 't1').name, 'Offline');
});

test('dos dispositivos editan campos distintos a la vez: se conservan ambos', async () => {
  const s = createFakeServer();
  const a = mk(s), b = mk(s); await a.init(); await b.init();
  await a.create('mw_tasks', { id: 't1', name: 'X', done: false }); await a.flush();
  await b.pull();
  await a.update('mw_tasks', 't1', { name: 'Y' });
  await b.update('mw_tasks', 't1', { done: true });
  await a.flush(); await b.flush();
  await a.pull(); await b.pull();
  for (const e of [a, b]) {
    assert.equal(e.get('mw_tasks', 't1').name, 'Y');
    assert.equal(e.get('mw_tasks', 't1').done, true);
  }
});

test('borrar es suave y llega al otro dispositivo (no resucita)', async () => {
  const s = createFakeServer();
  const a = mk(s), b = mk(s); await a.init(); await b.init();
  await a.create('mw_tasks', { id: 't1', name: 'X' }); await a.flush(); await b.pull();
  await a.remove('mw_tasks', 't1'); await a.flush();
  await b.pull();
  assert.equal(b.list('mw_tasks').length, 0);
  assert.ok(s.row('mw_tasks', 't1').deleted_at, 'la fila sigue en el servidor, marcada');
});

test('un pull no pisa una edición local pendiente', async () => {
  const s = createFakeServer();
  const a = mk(s), b = mk(s); await a.init(); await b.init();
  await a.create('mw_tasks', { id: 't1', name: 'X', done: false }); await a.flush(); await b.pull();
  await b.update('mw_tasks', 't1', { name: 'B-local' }); // sin flush
  await a.update('mw_tasks', 't1', { done: true }); await a.flush();
  await b.pull();
  assert.equal(b.get('mw_tasks', 't1').name, 'B-local');
  assert.equal(b.get('mw_tasks', 't1').done, true);
});

test('varias ediciones seguidas de la misma fila se juntan en un envío', async () => {
  const s = createFakeServer();
  const a = mk(s); await a.init();
  await a.create('mw_tasks', { id: 't1', name: 'X' });
  await a.update('mw_tasks', 't1', { name: 'Y' });
  await a.update('mw_tasks', 't1', { done: true });
  assert.equal(a.pending(), 1);
  await a.flush();
  assert.equal(s.row('mw_tasks', 't1').name, 'Y');
  assert.equal(s.row('mw_tasks', 't1').done, true);
});

test('tiempo real: un cambio de otro dispositivo aparece sin pull', async () => {
  const s = createFakeServer();
  const a = mk(s), b = mk(s); await a.init(); await b.init();
  b.startRealtime();
  await a.create('mw_tasks', { id: 't1', name: 'Live' }); await a.flush();
  assert.equal(b.get('mw_tasks', 't1').name, 'Live');
});

test('el pull es incremental (solo pide lo nuevo)', async () => {
  const s = createFakeServer();
  const a = mk(s); await a.init();
  await a.create('mw_tasks', { id: 't1', name: 'X' }); await a.flush();
  await a.pull();
  const calls = [];
  const orig = a.remote.select.bind(a.remote);
  a.remote.select = (t, since) => { calls.push(since); return orig(t, since); };
  await a.pull();
  assert.ok(calls[0], 'pide con cursor "since"');
});

test('avisa a la UI cuando cambian los datos', async () => {
  const s = createFakeServer();
  const a = mk(s); await a.init();
  let n = 0; a.onChange(() => n++);
  await a.create('mw_tasks', { id: 't1', name: 'X' });
  assert.ok(n >= 1);
});

test('editar mientras un envío va a medio camino no pierde la edición', async () => {
  const s = createFakeServer();
  const a = mk(s); await a.init();
  await a.create('mw_tasks', { id: 't1', name: 'X' }); await a.flush();
  await a.update('mw_tasks', 't1', { name: 'Y' });
  const orig = a.remote.update.bind(a.remote);
  let release; const gate = new Promise((r) => (release = r));
  a.remote.update = async (...args) => { await gate; return orig(...args); };
  const p = a.flush();                       // envío de "Y" en vuelo
  await a.update('mw_tasks', 't1', { name: 'Z' }); // edición durante el vuelo
  release(); await p;
  assert.equal(a.get('mw_tasks', 't1').name, 'Z');
  a.remote.update = orig; await a.flush();
  assert.equal(s.row('mw_tasks', 't1').name, 'Z');
});
