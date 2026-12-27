import type {
  MediaRecord,
  SavedAssetRecord,
  SavedCharacterRecord,
  SavedTextureRecord,
  StudioProject,
} from '../types/studio';

const DB_NAME = 'kinoblok_pro_db';
const DB_VERSION = 4;
export const LOCAL_OWNER_ID = 'local-guest';

const STORES = {
  projects: 'projects',
  userProjects: 'userProjects',
  projectDeletions: 'projectDeletions',
  characters: 'characters',
  userCharacters: 'userCharacters',
  textures: 'textures',
  userTextures: 'userTextures',
  assets: 'assets',
  userAssets: 'userAssets',
  media: 'media',
  userMedia: 'userMedia',
} as const;

const OWNED_STORE_MIGRATIONS = [
  [STORES.characters, STORES.userCharacters],
  [STORES.textures, STORES.userTextures],
  [STORES.assets, STORES.userAssets],
  [STORES.media, STORES.userMedia],
] as const;

export interface LocalProjectDeletion {
  ownerId: string;
  projectId: string;
  deletedAt: number;
}

type OwnedProject = StudioProject & { ownerId: string };
type OwnedRecord<T> = T & { ownerId: string };

function stripOwnerId<T extends { id: string }>(record: OwnedRecord<T>): Omit<T, 'ownerId'> {
  const { ownerId: _ownerId, ...value } = record;
  return value;
}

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

      const transaction = req.transaction!;
      for (const [, ownedStoreName] of OWNED_STORE_MIGRATIONS) {
        const store = db.objectStoreNames.contains(ownedStoreName)
          ? transaction.objectStore(ownedStoreName)
          : db.createObjectStore(ownedStoreName, { keyPath: ['ownerId', 'id'] });
        if (!store.indexNames.contains('ownerId')) {
          store.createIndex('ownerId', 'ownerId', { unique: false });
        }
      }

      for (const [legacyStoreName, ownedStoreName] of OWNED_STORE_MIGRATIONS) {
        if (!db.objectStoreNames.contains(legacyStoreName)) continue;
        const legacyStore = transaction.objectStore(legacyStoreName);
        const ownedStore = transaction.objectStore(ownedStoreName);
        const legacyRecords = legacyStore.getAll();
        legacyRecords.onsuccess = () => {
          for (const record of legacyRecords.result as { id: string }[]) {
            ownedStore.put({ ...record, ownerId: LOCAL_OWNER_ID });
          }
          legacyStore.clear();
        };
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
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

async function listOwnedRecords<T extends { id: string }>(
  storeName: string,
  ownerId: string
): Promise<Omit<T, 'ownerId'>[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).index('ownerId').getAll(ownerId);
    request.onsuccess = () =>
      resolve((request.result || []).map((record: OwnedRecord<T>) => stripOwnerId(record)));
    request.onerror = () => reject(request.error);
  });
}

async function putOwnedRecord<T extends { id: string }>(
  storeName: string,
  record: T,
  ownerId: string
): Promise<void> {
  return putOne(storeName, { ...record, ownerId });
}

async function getOwnedRecord<T extends { id: string }>(
  storeName: string,
  id: string,
  ownerId: string
): Promise<Omit<T, 'ownerId'> | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const request = tx.objectStore(storeName).get([ownerId, id]);
    request.onsuccess = () => {
      const record = request.result as OwnedRecord<T> | undefined;
      if (!record) {
        resolve(undefined);
        return;
      }
      resolve(stripOwnerId(record));
    };
    request.onerror = () => reject(request.error);
  });
}

async function deleteOwnedRecord(
  storeName: string,
  id: string,
  ownerId: string
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete([ownerId, id]);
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
    const localScopedRequest =
      ownerId === LOCAL_OWNER_ID
        ? null
        : userStore.index('ownerId').getAll(LOCAL_OWNER_ID);
    const legacyRequest = legacyStore.getAll();
    let scopedProjects: OwnedProject[] = [];
    let localScopedProjects: OwnedProject[] = [];
    let legacyProjects: StudioProject[] = [];
    let scopedReady = false;
    let localScopedReady = ownerId === LOCAL_OWNER_ID;
    let legacyReady = false;
    let migratedProjects: StudioProject[] = [];

    const migrateLegacyProjects = () => {
      if (!scopedReady || !localScopedReady || !legacyReady) return;
      const scopedIds = new Set(scopedProjects.map((project) => project.id));
      const localScopedIds = new Set(localScopedProjects.map((project) => project.id));
      migratedProjects = scopedProjects.map(({ ownerId: _ownerId, ...project }) => project);
      for (const project of legacyProjects) {
        if (!localScopedIds.has(project.id)) {
          userStore.put({ ...project, ownerId: LOCAL_OWNER_ID });
        }
        if (ownerId === LOCAL_OWNER_ID && !scopedIds.has(project.id)) {
          migratedProjects.push(project);
        }
      }
      if (legacyProjects.length > 0) legacyStore.clear();
    };

    scopedRequest.onsuccess = () => {
      scopedProjects = (scopedRequest.result || []) as OwnedProject[];
      scopedReady = true;
      if (ownerId === LOCAL_OWNER_ID) {
        localScopedProjects = scopedProjects;
        localScopedReady = true;
      }
      migrateLegacyProjects();
    };
    if (localScopedRequest) {
      localScopedRequest.onsuccess = () => {
        localScopedProjects = (localScopedRequest.result || []) as OwnedProject[];
        localScopedReady = true;
        migrateLegacyProjects();
      };
    }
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
export async function listSavedCharacters(ownerId: string): Promise<SavedCharacterRecord[]> {
  const items = await listOwnedRecords<SavedCharacterRecord>(STORES.userCharacters, ownerId);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveCharacterToLibrary(
  record: SavedCharacterRecord,
  ownerId: string
): Promise<void> {
  return putOwnedRecord(STORES.userCharacters, record, ownerId);
}

export async function deleteSavedCharacter(id: string, ownerId: string): Promise<void> {
  return deleteOwnedRecord(STORES.userCharacters, id, ownerId);
}

// Custom Painted Shirt Textures Library
export async function listSavedTextures(ownerId: string): Promise<SavedTextureRecord[]> {
  const items = await listOwnedRecords<SavedTextureRecord>(STORES.userTextures, ownerId);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveTextureToLibrary(
  record: SavedTextureRecord,
  ownerId: string
): Promise<void> {
  return putOwnedRecord(STORES.userTextures, record, ownerId);
}

export async function deleteSavedTexture(id: string, ownerId: string): Promise<void> {
  return deleteOwnedRecord(STORES.userTextures, id, ownerId);
}

// Custom Created Assets Library (Houses, Buildings, Objects)
export async function listSavedAssets(ownerId: string): Promise<SavedAssetRecord[]> {
  const items = await listOwnedRecords<SavedAssetRecord>(STORES.userAssets, ownerId);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveAssetToLibrary(
  record: SavedAssetRecord,
  ownerId: string
): Promise<void> {
  return putOwnedRecord(STORES.userAssets, record, ownerId);
}

export async function deleteSavedAsset(id: string, ownerId: string): Promise<void> {
  return deleteOwnedRecord(STORES.userAssets, id, ownerId);
}

// Audio Media Blobs (Music & Recorded Voiceovers)
export async function saveMediaBlob(record: MediaRecord, ownerId: string): Promise<void> {
  return putOwnedRecord(STORES.userMedia, record, ownerId);
}

export async function getMediaBlob(id: string, ownerId: string): Promise<MediaRecord | undefined> {
  return getOwnedRecord<MediaRecord>(STORES.userMedia, id, ownerId);
}

export async function listMediaBlobs(ownerId: string): Promise<MediaRecord[]> {
  const items = await listOwnedRecords<MediaRecord>(STORES.userMedia, ownerId);
  return items.sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteMediaBlob(id: string, ownerId: string): Promise<void> {
  return deleteOwnedRecord(STORES.userMedia, id, ownerId);
}
