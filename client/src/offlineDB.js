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

// 2. Save Data (When Offline)
export const saveOfflineObservation = async (data) => {
  const db = await initDB();
  await db.add(STORE_NAME, data);
  return true;
};

// 3. Get All Pending Items
export const getPendingObservations = async () => {
  const db = await initDB();
  return db.getAll(STORE_NAME);
};

// 4. Delete Item (After successful sync)
export const deleteOfflineObservation = async (id) => {
  const db = await initDB();
  await db.delete(STORE_NAME, id);
};
