import type { IconLibraryStore, InstalledIconLibrary } from "./icon-library-manager.ts";

const DB_NAME = "berkios.graphic.icon-libraries";
const DB_VERSION = 1;
const STORE_NAME = "installed";

/** Stockage durable des bibliothèques et de leurs polices/assets, disponible dans les navigateurs modernes. */
export class IndexedDbIconLibraryStore implements IconLibraryStore {
  private database?: Promise<IDBDatabase>;

  private open(): Promise<IDBDatabase> {
    if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB n'est pas disponible dans cet environnement."));
    if (!this.database) {
      this.database = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "manifest.id" });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Ouverture du stockage d'icônes impossible."));
        request.onblocked = () => reject(new Error("Le stockage d'icônes est bloqué par une autre fenêtre du Studio."));
      });
    }
    return this.database;
  }

  async list(): Promise<InstalledIconLibrary[]> {
    const db = await this.open();
    return transactionResult<InstalledIconLibrary[]>(db, "readonly", (store) => store.getAll());
  }

  async get(id: string): Promise<InstalledIconLibrary | undefined> {
    const db = await this.open();
    return transactionResult<InstalledIconLibrary | undefined>(db, "readonly", (store) => store.get(id));
  }

  async put(library: InstalledIconLibrary): Promise<void> {
    const db = await this.open();
    await transactionResult<unknown>(db, "readwrite", (store) => store.put(library));
  }

  async remove(id: string): Promise<void> {
    const db = await this.open();
    await transactionResult<unknown>(db, "readwrite", (store) => store.delete(id));
  }
}

function transactionResult<T>(db: IDBDatabase, mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const request = operation(transaction.objectStore(STORE_NAME));
    let result: T;
    request.onsuccess = () => { result = request.result as T; };
    request.onerror = () => reject(request.error ?? new Error("Opération sur le stockage d'icônes impossible."));
    transaction.oncomplete = () => resolve(result!);
    transaction.onerror = () => reject(transaction.error ?? new Error("Transaction du stockage d'icônes échouée."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Transaction du stockage d'icônes annulée."));
  });
}
