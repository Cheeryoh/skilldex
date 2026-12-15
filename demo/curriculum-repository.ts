import { emptyCurriculumState, type CurriculumCommand, type CurriculumRepository, type CurriculumState } from "@/lib/curriculum-contracts";
import { applyCurriculumCommand } from "@/lib/curriculum-governance";

const storeName = "curriculum";
const stateKey = "workspace";
let connection: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("SkillDexPublicDemo", 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName);
    open.onsuccess = () => {
      open.result.onversionchange = () => {
        open.result.close();
        connection = undefined;
      };
      resolve(open.result);
    };
    open.onerror = () => reject(open.error);
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function access(command?: CurriculumCommand): Promise<CurriculumState> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(storeName, command ? "readwrite" : "readonly");
    const store = tx.objectStore(storeName);
    const request = store.get(stateKey);
    let result = emptyCurriculumState;
    let failure: unknown;
    request.onsuccess = () => {
      const previous = (request.result as CurriculumState | undefined) ?? emptyCurriculumState;
      try {
        result = command ? applyCurriculumCommand(previous, command) : previous;
        if (result !== previous) store.put(result, stateKey);
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new Error("Browser storage could not save this workspace."));
    tx.onerror = () => reject(tx.error ?? new Error("Browser storage is unavailable."));
  });
}

export const browserCurriculumRepository: CurriculumRepository = {
  read: () => access(),
  execute: access,
};
