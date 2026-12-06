// Modo demo (?demo=1): datos de ejemplo en memoria, sin red. Sirve para tests y para enseñar.
import { SyncEngine } from './sync.js';
import { createFakeServer, memoryStorage } from './demo-remote.js';
import { today, addDays, mondayOf } from './ui.js';

export async function demoEngine(tables) {
  const server = createFakeServer();
  const seed = server.client();
  const d = today();
  const rows = {
    mw_projects: [
      { id: 'p1', name: 'ASICS · spot running 3D', area: 'clientes', status: 'now', priority: 1, goal: 'Entregar el spot de 15 s con el render final', target_date: addDays(d, 12) },
      { id: 'p2', name: 'Animaciones para el portfolio', area: 'monart', status: 'now', priority: 2, goal: '3 loops cortos para reel y redes' },
      { id: 'p3', name: 'Curso Houdini · partículas', area: 'monart', status: 'next', priority: 3 },
      { id: 'p4', name: 'Reforma del estudio en casa', area: 'vida', status: 'later', priority: 4 },
    ],
    mw_milestones: [
      { id: 'm1', project_id: 'p1', name: 'Animática aprobada por el cliente', position: 1, done: true },
      { id: 'm2', project_id: 'p1', name: 'Modelado y shading de la zapatilla', position: 2, notes: 'Pedir referencias de material al cliente' },
      { id: 'm3', project_id: 'p1', name: 'Render final + composición', position: 3 },
      { id: 'm4', project_id: 'p2', name: 'Loop 1: globo MONART deformándose', position: 1 },
      { id: 'm5', project_id: 'p2', name: 'Loop 2: tipografía con simulación de tela', position: 2 },
    ],
    mw_tasks: [
      { id: 't1', name: 'Modelar la suela con detalle de goma', area: 'clientes', prio: 'alta', due_date: d, due_time: '10:00', estimate_min: 150, project_id: 'p1' },
      { id: 't2', name: 'Responder email de El Contable sobre el trimestre', area: 'clientes', prio: 'media', due_date: d },
      { id: 't3', name: 'Shading: tejido técnico con normal map de malla muy larga para probar que el texto no se corta en móvil', area: 'clientes', prio: 'alta', due_date: d, due_time: '15:00', estimate_min: 180, project_id: 'p1' },
      { id: 't4', name: 'Grabar pase de 30 s del loop del globo', area: 'monart', prio: 'media', due_date: addDays(d, 1), due_time: '16:00' },
      { id: 't5', name: 'Pedir cita al veterinario', area: 'vida', prio: 'baja', due_date: addDays(d, -2) },
      { id: 't6', name: 'Comprar pienso', area: 'vida', prio: 'media', due_date: d, done: true, done_at: new Date().toISOString() },
    ],
    mw_events: [
      { id: 'e1', name: 'Paseo perro', date: d, time: '09:00', area: 'vida' },
      { id: 'e2', name: 'Paseo perro', date: d, time: '13:00', area: 'vida' },
      { id: 'e3', name: 'Llamada con ASICS', date: d, time: '17:30', area: 'clientes' },
      { id: 'e4', name: 'Paseo perro', date: d, time: '19:00', area: 'vida' },
      { id: 'e5', name: 'Cumple de mamá', date: addDays(d, 3), area: 'vida' },
    ],
    mw_missions: [
      { id: 'w1', week: mondayOf(d), position: 1, name: 'Cerrar el modelado de ASICS', area: 'clientes' },
      { id: 'w2', week: mondayOf(d), position: 2, name: 'Primer loop del portfolio', area: 'monart', done: true },
      { id: 'w3', week: mondayOf(d), position: 3, name: 'Organizar la factura del trimestre', area: 'vida' },
    ],
    mw_inbox: [{ id: 'i1', text: '💡 FOOH navideño con bola gigante en Barcelona', created_at: new Date().toISOString() }],
  };
  for (const [t, list] of Object.entries(rows)) for (const r of list) await seed.insert(t, r);
  const engine = new SyncEngine({ remote: server.client(), storage: memoryStorage(), tables, autoFlush: true, retryMs: 500 });
  await engine.init();
  await engine.pull();
  engine.startRealtime();
  return engine;
}
