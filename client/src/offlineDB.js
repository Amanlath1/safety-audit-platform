import { openDB } from 'idb';

const DB_NAME = 'safety-audit-offline';
const STORE_NAME = 'pending-observations';

// 1. Initialize DB
export const initDB = async () => {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    },
  });
};

// Helper: Convert a File to a plain serializable object for IndexedDB.
// File objects cannot be stored directly (DataCloneError). We store the raw
// binary data as an ArrayBuffer alongside the filename and MIME type so we
// can fully reconstruct the File on read-back.
const fileToStorable = (file) =>
  file.arrayBuffer().then((buffer) => ({
    name: file.name,
    type: file.type,
    buffer,
  }));

// Helper: Reconstruct a File from its stored representation.
// Falls back gracefully if the stored entry is already a File/Blob
// (i.e. was stored by an older version of this code on a lenient browser).
const storableToFile = (entry) => {
  if (entry instanceof File || entry instanceof Blob) return entry;
  const { name, type, buffer } = entry;
  return new File([buffer], name || 'image.jpg', { type: type || 'image/jpeg' });
};

// 2. Save Data (When Offline)
// Converts any File objects in data.files to storable ArrayBuffer form
// before writing to IndexedDB to avoid DataCloneError.
export const saveOfflineObservation = async (data) => {
  const db = await initDB();
  const storableFiles = data.files && data.files.length > 0
    ? await Promise.all(data.files.map(fileToStorable))
    : [];
  await db.add(STORE_NAME, { ...data, files: storableFiles });
  return true;
};

// 3. Get All Pending Items
// Reconstructs File objects from the stored ArrayBuffer representation
// so the sync engine can pass them directly to FormData.
export const getPendingObservations = async () => {
  const db = await initDB();
  const rows = await db.getAll(STORE_NAME);
  return rows.map((row) => ({
    ...row,
    files: (row.files || []).map(storableToFile),
  }));
};

// 4. Delete Item (After successful sync)
export const deleteOfflineObservation = async (id) => {
  const db = await initDB();
  await db.delete(STORE_NAME, id);
};
