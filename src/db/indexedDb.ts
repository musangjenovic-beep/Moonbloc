import type {
  MediaRecord,
  SavedAssetRecord,
  SavedCharacterRecord,
  SavedTextureRecord,
  StudioProject,
} from '../types/studio';

const DB_NAME = 'kinoblok_pro_db';
const DB_VERSION = 3;

const STORES = {
  projects: 'projects',
  userProjects: 'userProjects',
  projectDeletions: 'projectDeletions',
  characters: 'characters',
  textures: 'textures',
  assets: 'assets',
  media: 'media',
} as const;

export interface LocalProjectDeletion {
  ownerId: string;
  projectId: string;
  deletedAt: number;
}

type OwnedProject = StudioProject & { ownerId: string };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.projects)) {
        db.createObjectStore(STORES.projects, { keyPath: 'id' });
      }
      const userProjects = db.objectStoreNames.contains(STORES.userProjects)
        ? req.transaction!.objectStore(STORES.userProjects)
        : db.createObjectStore(STORES.userProjects, { keyPath: ['ownerId', 'id'] });
      if (!userProjects.indexNames.contains('ownerId')) {
        userProjects.createIndex('ownerId', 'ownerId', { unique: false });
      }
      const projectDeletions = db.objectStoreNames.contains(STORES.projectDeletions)
        ? req.transaction!.objectStore(STORES.projectDeletions)
        : db.createObjectStore(STORES.projectDeletions, {
            keyPath: ['ownerId', 'projectId'],
          });
      if (!projectDeletions.indexNames.contains('ownerId')) {
        projectDeletions.createIndex('ownerId', 'ownerId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.characters)) {
        db.createObjectStore(STORES.characters, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.textures)) {
        db.createObjectStore(STORES.textures, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.assets)) {
        db.createObjectStore(STORES.assets, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.media)) {
        db.createObjectStore(STORES.media, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result || []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putOne<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getOne<T>(storeName: string, id: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function deleteOne(storeName: string, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Projects
export async function listProjects(ownerId: string): Promise<StudioProject[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.projects, STORES.userProjects], 'readwrite');
    const legacyStore = tx.objectStore(STORES.projects);
    const userStore = tx.objectStore(STORES.userProjects);
    const scopedRequest = userStore.index('ownerId').getAll(ownerId);
    const legacyRequest = legacyStore.getAll();
    let scopedProjects: OwnedProject[] = [];
    let legacyProjects: StudioProject[] = [];
    let scopedReady = false;
    let legacyReady = false;
    let migratedProjects: StudioProject[] = [];

    const migrateLegacyProjects = () => {
      if (!scopedReady || !legacyReady) return;
      const scopedIds = new Set(scopedProjects.map((project) => project.id));
      migratedProjects = scopedProjects.map(({ ownerId: _ownerId, ...project }) => project);
      for (const project of legacyProjects) {
        if (scopedIds.has(project.id)) continue;
        userStore.put({ ...project, ownerId });
        migratedProjects.push(project);
      }
      if (legacyProjects.length > 0) legacyStore.clear();
    };

    scopedRequest.onsuccess = () => {
      scopedProjects = (scopedRequest.result || []) as OwnedProject[];
      scopedReady = true;
      migrateLegacyProjects();
    };
    legacyRequest.onsuccess = () => {
      legacyProjects = (legacyRequest.result || []) as StudioProject[];
      legacyReady = true;
      migrateLegacyProjects();
    };
    tx.oncomplete = () =>
      resolve(migratedProjects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Migration locale des projets annulée.'));
  });
}

export async function saveProject(project: StudioProject, ownerId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.userProjects, STORES.projectDeletions], 'readwrite');
    tx.objectStore(STORES.userProjects).put({
      ...project,
      ownerId,
      updatedAt: project.updatedAt || Date.now(),
    });
    tx.objectStore(STORES.projectDeletions).delete([ownerId, project.id]);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteProject(id: string, ownerId: string): Promise<void> {
  return markProjectDeleted(id, ownerId, Date.now());
}

export async function markProjectDeleted(
  projectId: string,
  ownerId: string,
  deletedAt: number
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORES.userProjects, STORES.projectDeletions], 'readwrite');
    tx.objectStore(STORES.userProjects).delete([ownerId, projectId]);
    tx.objectStore(STORES.projectDeletions).put({ ownerId, projectId, deletedAt });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listProjectDeletions(ownerId: string): Promise<LocalProjectDeletion[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.projectDeletions, 'readonly');
    const request = tx.objectStore(STORES.projectDeletions).index('ownerId').getAll(ownerId);
    request.onsuccess = () =>
      resolve((request.result || []) as LocalProjectDeletion[]);
    request.onerror = () => reject(request.error);
  });
}

export async function clearProjectDeletion(projectId: string, ownerId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.projectDeletions, 'readwrite');
    tx.objectStore(STORES.projectDeletions).delete([ownerId, projectId]);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Saved Characters Library
export async function listSavedCharacters(): Promise<SavedCharacterRecord[]> {
  const items = await getAll<SavedCharacterRecord>(STORES.characters);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveCharacterToLibrary(record: SavedCharacterRecord): Promise<void> {
  return putOne(STORES.characters, record);
}

export async function deleteSavedCharacter(id: string): Promise<void> {
  return deleteOne(STORES.characters, id);
}

// Custom Painted Shirt Textures Library
export async function listSavedTextures(): Promise<SavedTextureRecord[]> {
  const items = await getAll<SavedTextureRecord>(STORES.textures);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveTextureToLibrary(record: SavedTextureRecord): Promise<void> {
  return putOne(STORES.textures, record);
}

export async function deleteSavedTexture(id: string): Promise<void> {
  return deleteOne(STORES.textures, id);
}

// Custom Created Assets Library (Houses, Buildings, Objects)
export async function listSavedAssets(): Promise<SavedAssetRecord[]> {
  const items = await getAll<SavedAssetRecord>(STORES.assets);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveAssetToLibrary(record: SavedAssetRecord): Promise<void> {
  return putOne(STORES.assets, record);
}

export async function deleteSavedAsset(id: string): Promise<void> {
  return deleteOne(STORES.assets, id);
}

// Audio Media Blobs (Music & Recorded Voiceovers)
export async function saveMediaBlob(record: MediaRecord): Promise<void> {
  return putOne(STORES.media, record);
}

export async function getMediaBlob(id: string): Promise<MediaRecord | undefined> {
  return getOne<MediaRecord>(STORES.media, id);
}

export async function listMediaBlobs(): Promise<MediaRecord[]> {
  const items = await getAll<MediaRecord>(STORES.media);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteMediaBlob(id: string): Promise<void> {
  return deleteOne(STORES.media, id);
}
