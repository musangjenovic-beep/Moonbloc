import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexedDB } from 'fake-indexeddb';

globalThis.indexedDB = indexedDB;

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionComplete(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

async function createLegacyDatabase() {
  const request = indexedDB.open('kinoblok_pro_db', 3);
  request.onupgradeneeded = () => {
    const database = request.result;
    database.createObjectStore('projects', { keyPath: 'id' });
    const userProjects = database.createObjectStore('userProjects', {
      keyPath: ['ownerId', 'id'],
    });
    userProjects.createIndex('ownerId', 'ownerId', { unique: false });
    const deletions = database.createObjectStore('projectDeletions', {
      keyPath: ['ownerId', 'projectId'],
    });
    deletions.createIndex('ownerId', 'ownerId', { unique: false });
    database.createObjectStore('characters', { keyPath: 'id' });
    database.createObjectStore('textures', { keyPath: 'id' });
    database.createObjectStore('assets', { keyPath: 'id' });
    database.createObjectStore('media', { keyPath: 'id' });
  };
  const database = await requestResult(request);
  const transaction = database.transaction(
    ['projects', 'characters', 'textures', 'assets', 'media'],
    'readwrite'
  );
  transaction.objectStore('projects').put({
    id: 'legacy-project',
    title: 'Legacy project',
    updatedAt: 1,
  });
  transaction.objectStore('characters').put({ id: 'legacy-character', name: 'Legacy' });
  transaction.objectStore('textures').put({ id: 'legacy-texture', name: 'Legacy' });
  transaction.objectStore('assets').put({ id: 'legacy-asset', name: 'Legacy' });
  transaction.objectStore('media').put({
    id: 'legacy-media',
    name: 'Legacy',
    blob: new Blob(['legacy audio']),
  });
  await transactionComplete(transaction);
  database.close();
}

test('legacy local records migrate to guest scope and stay isolated by owner', async () => {
  await createLegacyDatabase();
  const database = await import('../../src/db/indexedDb.ts');
  const guestId = database.LOCAL_OWNER_ID;

  assert.equal((await database.listProjects('user-a')).length, 0);
  assert.equal((await database.listProjects(guestId))[0].id, 'legacy-project');

  assert.equal((await database.listSavedCharacters('user-a')).length, 0);
  const guestCharacters = await database.listSavedCharacters(guestId);
  assert.equal(guestCharacters[0].id, 'legacy-character');
  assert.equal('ownerId' in guestCharacters[0], false);
  assert.equal((await database.listSavedTextures('user-a')).length, 0);
  assert.equal((await database.listSavedAssets('user-a')).length, 0);
  assert.equal(await database.getMediaBlob('legacy-media', 'user-a'), undefined);
  const guestMedia = await database.getMediaBlob('legacy-media', guestId);
  assert.equal(guestMedia.id, 'legacy-media');
  assert.equal('ownerId' in guestMedia, false);

  await database.saveCharacterToLibrary({ id: 'char-a', savedAt: 2 }, 'user-a');
  assert.deepEqual(
    (await database.listSavedCharacters('user-a')).map(({ id }) => id),
    ['char-a']
  );
  assert.deepEqual(
    (await database.listSavedCharacters(guestId)).map(({ id }) => id),
    ['legacy-character']
  );
});
