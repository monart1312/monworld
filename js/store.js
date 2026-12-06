// Almacén local clave-valor sobre IndexedDB (sobrevive a recargas y modo avión).
const DB = 'monworld', STORE = 'kv';

function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export function idbStorage() {
  const dbp = open();
  const tx = async (mode, fn) => {
    const db = await dbp;
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    get: (k) => tx('readonly', (s) => s.get(k)),
    set: (k, v) => tx('readwrite', (s) => s.put(v, k)),
    clear: () => tx('readwrite', (s) => s.clear()),
  };
}

// Pide al navegador que no borre los datos por falta de espacio.
export async function persistStorage() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}
