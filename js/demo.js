// Modo demo (?demo=1): datos de ejemplo en memoria, sin red. Sirve para tests y para enseñar.
import { SyncEngine } from './sync.js';
import { createFakeServer, memoryStorage } from './demo-remote.js';

export async function demoEngine(tables, data) {
  const server = createFakeServer();
  const seed = server.client();
  for (const [t, list] of Object.entries(data)) for (const r of list) await seed.insert(t, r);
  const engine = new SyncEngine({ remote: server.client(), storage: memoryStorage(), tables, autoFlush: true, retryMs: 500 });
  await engine.init();
  await engine.pull();
  engine.startRealtime();
  return engine;
}
