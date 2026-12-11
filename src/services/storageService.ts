import { AppConfig, PageConfig } from '../types';

const DB_NAME = 'PDFLayoutWebDB';
const STORE_NAME = 'projectStore';
const KEY_FILE = 'currentFile';
const KEY_FILENAME = 'currentFileName';
const KEY_CONFIG = 'currentConfig';
const KEY_PAGES = 'currentPages';
const KEY_FILTER_MODE = 'pageFilterMode';
const KEY_SELECTED_IDS = 'selectedPageIds';

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveSessionFile = async (file: ArrayBuffer, fileName: string) => {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  store.put(file, KEY_FILE);
  store.put(fileName, KEY_FILENAME);
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

export const saveSessionConfig = async (
  config: AppConfig,
  pages: PageConfig[],
  pageFilterMode: 'keep' | 'remove' = 'remove',
  selectedPageIds: number[] = []
) => {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  store.put(config, KEY_CONFIG);
  store.put(pages, KEY_PAGES);
  store.put(pageFilterMode, KEY_FILTER_MODE);
  store.put(selectedPageIds, KEY_SELECTED_IDS);
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

export const loadProject = async (): Promise<{
  file: ArrayBuffer | null;
  fileName: string | null;
  config: AppConfig | null;
  pages: PageConfig[] | null;
  pageFilterMode: 'keep' | 'remove' | null;
  selectedPageIds: number[] | null;
}> => {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readonly');
  const store = tx.objectStore(STORE_NAME);

  const fileReq = store.get(KEY_FILE);
  const fileNameReq = store.get(KEY_FILENAME);
  const configReq = store.get(KEY_CONFIG);
  const pagesReq = store.get(KEY_PAGES);
  const modeReq = store.get(KEY_FILTER_MODE);
  const selectedReq = store.get(KEY_SELECTED_IDS);

  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve({
        file: fileReq.result || null,
        fileName: fileNameReq.result || null,
        config: configReq.result || null,
        pages: pagesReq.result || null,
        pageFilterMode: modeReq.result || null,
        selectedPageIds: selectedReq.result || null,
      });
    };
    tx.onerror = () => reject(tx.error);
  });
};

export const clearProject = async () => {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  store.clear();
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};
