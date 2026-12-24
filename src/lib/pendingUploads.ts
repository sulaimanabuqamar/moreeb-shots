// Photos waiting to upload, kept on the phone (IndexedDB) until each one is sent, so closing the app mid-upload
// loses nothing: the next time the photographer opens the app, it offers to send what didn't go.
// job = the photographer's job the photo is for, car = "White Patrol" (missing on photos kept by the old app: the code still finds the job).
export type Pending = { id: string; code: string; job?: string; car?: string; drone: boolean; name: string; type: string; blob: Blob; at: number };

const DB = "ms-uploads", STORE = "pending";
function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
/** Resolves with what the request found, or null when the phone couldn't do it. */
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<{ found?: T } | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => (db.close(), resolve({ found: req ? (req.result as T) : undefined }));
      tx.onerror = tx.onabort = () => (db.close(), resolve(null));
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/** Keeps the photos on the phone. A private tab in Safari can't keep files, only their bytes, so then those are kept, one photo at a time. */
export async function savePending(items: Pending[]) {
  if (await run("readwrite", (s) => void items.forEach((p) => s.put(p)))) return;
  for (const { blob, ...p } of items) {
    const bytes = await blob.arrayBuffer();
    await run("readwrite", (s) => s.put({ ...p, bytes }));
  }
}
export const removePending = (id: string) => run("readwrite", (s) => s.delete(id));
export const clearPending = () => run("readwrite", (s) => s.clear());
export async function listPending(): Promise<Pending[]> {
  const kept = (await run<(Omit<Pending, "blob"> & { blob?: Blob; bytes?: ArrayBuffer })[]>("readonly", (s) => s.getAll()))?.found ?? [];
  return kept.map(({ bytes, ...p }) => ({ ...p, blob: p.blob ?? new Blob([bytes!], { type: p.type }) })).sort((a, b) => a.at - b.at);
}
