
const DB_NAME = 'SubloftDB';
const STORE_NAME = 'audio_blobs';
const VERSION = 1;

export const storageService = {
  db: null as IDBDatabase | null,

  async init() {
    if (this.db) return;
    return new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, VERSION);
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = (event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        resolve();
      };
      request.onerror = (event) => reject(event);
    });
  },

  async saveAudioBlob(blob: Blob): Promise<string> {
    await this.init();
    const id = `audio_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(blob, id);
      request.onsuccess = () => resolve(id);
      request.onerror = () => reject(request.error);
    });
  },

  async getAudioBlob(id: string): Promise<Blob | null> {
    await this.init();
    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result as Blob || null);
      request.onerror = () => reject(request.error);
    });
  },

  async deleteAudioBlob(id: string): Promise<void> {
      await this.init();
      return new Promise((resolve, reject) => {
          const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const request = store.delete(id);
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
      });
  },

  async clearStorage(): Promise<void> {
      await this.init();
      return new Promise((resolve, reject) => {
          const transaction = this.db!.transaction([STORE_NAME], 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const request = store.clear();
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
      });
  },

  async getStorageStats(): Promise<{ usage: number, count: number }> {
     await this.init();
     return new Promise((resolve) => {
         const transaction = this.db!.transaction([STORE_NAME], 'readonly');
         const store = transaction.objectStore(STORE_NAME);
         const countReq = store.count();
         countReq.onsuccess = async () => {
             let usage = 0;
             if (navigator.storage && navigator.storage.estimate) {
                 try {
                     const estimate = await navigator.storage.estimate();
                     usage = estimate.usage || 0;
                 } catch (e) {
                     console.warn('Storage estimate failed', e);
                 }
             }
             resolve({ usage, count: countReq.result });
         };
         countReq.onerror = () => resolve({ usage: 0, count: 0 });
     });
  }
};
