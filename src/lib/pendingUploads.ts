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
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => (db.close(), resolve(req ? (req.result as T) : undefined));
      tx.onerror = tx.onabort = () => (db.close(), resolve(undefined));
    } catch {
      db.close();
      resolve(undefined);
    }
  });
}
export const savePending = (items: Pending[]) => run("readwrite", (s) => void items.forEach((p) => s.put(p)));
export const removePending = (id: string) => run("readwrite", (s) => s.delete(id));
export const clearPending = () => run("readwrite", (s) => s.clear());
export const listPending = async () => ((await run<Pending[]>("readonly", (s) => s.getAll())) ?? []).sort((a, b) => a.at - b.at);
