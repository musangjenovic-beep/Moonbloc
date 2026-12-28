import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createClient, type User } from '@supabase/supabase-js';
import { createApp, type UserClientFactory } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const testUser: User = {
  id: 'd9428888-122b-4b6d-810a-0a2d00000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'studio@example.test',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00.000Z',
};

interface MockRequestRecord {
  url: string;
  method: string;
  authorization: string | null;
  body?: unknown;
}

function createMockSupabaseFactory() {
  const requests: MockRequestRecord[] = [];
  const store = new Map<
    string,
    { project_id: string; payload: Record<string, unknown>; updated_at: string; deleted_at: string | null }
  >([
    [
      'proj-owned',
      {
        project_id: 'proj-owned',
        payload: { id: 'proj-owned', title: 'My project' },
        updated_at: '2026-01-01T00:00:00.000Z',
        deleted_at: null,
      },
    ],
  ]);

  const clientFactory: UserClientFactory = (url, publishableKey, accessToken) =>
    createClient(url, publishableKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      global: {
        headers: { Authorization: `Bearer ${accessToken}` },
        fetch: async (input, init) => {
          const request = new Request(input, init);
          const parsedUrl = new URL(request.url);
          const record: MockRequestRecord = {
            url: request.url,
            method: request.method,
            authorization: request.headers.get('authorization'),
          };
          requests.push(record);

          if (parsedUrl.pathname.endsWith('/auth/v1/user')) {
            return Response.json(testUser);
          }
          if (parsedUrl.pathname.endsWith('/rest/v1/studio_projects')) {
            const accept = request.headers.get('accept') || '';
            const wantsObject = accept.includes('application/vnd.pgrst.object+json');
            const projectIdParam = parsedUrl.searchParams.get('project_id');
            const eqProjectId = projectIdParam?.startsWith('eq.')
              ? projectIdParam.slice(3)
              : null;

            if (request.method === 'GET') {
              if (eqProjectId) {
                const row = store.get(eqProjectId);
                if (!row) {
                  return wantsObject
                    ? Response.json({ message: 'Not found' }, { status: 406 })
                    : Response.json([]);
                }
                return wantsObject ? Response.json(row) : Response.json([row]);
              }
              const rows = [...store.values()].filter((row) =>
                parsedUrl.searchParams.get('deleted_at') === 'is.null'
                  ? row.deleted_at === null
                  : true
              );
              return Response.json(rows);
            }
            if (request.method === 'POST') {
              const body = (await request.json()) as {
                owner_id: string;
                project_id: string;
                payload: Record<string, unknown>;
                updated_at: string;
                deleted_at: string | null;
              };
              record.body = body;
              const stored = {
                project_id: body.project_id,
                payload: body.payload,
                updated_at: body.updated_at,
                deleted_at: body.deleted_at,
              };
              store.set(body.project_id, stored);
              return Response.json(wantsObject ? stored : [stored], { status: 201 });
            }
            if (request.method === 'PATCH') {
              const body = (await request.json()) as { deleted_at?: string };
              record.body = body;
              const row = eqProjectId ? store.get(eqProjectId) : undefined;
              const updated = {
                project_id: eqProjectId ?? 'proj-owned',
                deleted_at: body.deleted_at ?? '2026-01-02T00:00:00.000Z',
              };
              if (row) {
                store.set(row.project_id, { ...row, deleted_at: updated.deleted_at });
              }
              return Response.json(wantsObject ? updated : [updated]);
            }
          }
          return Response.json({ message: 'Unexpected test request.' }, { status: 404 });
        },
      },
    });
  return { clientFactory, requests };
}

const testConfig = {
  port: 0,
  frontendOrigins: ['https://studio.example'],
  supabaseUrl: 'https://supabase.example',
  supabasePublishableKey: 'sb_publishable_test',
};

async function withServer(
  run: (baseUrl: string) => Promise<void>,
  clientFactory?: UserClientFactory
) {
  const server = createServer(
    createApp(testConfig, clientFactory)
  );
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

test('health endpoint returns a non-sensitive status', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/healthz`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
    assert.equal(response.headers.get('x-powered-by'), null);
  });
});

test('CORS only allows configured frontend origins', async () => {
  await withServer(async (baseUrl) => {
    const allowed = await fetch(`${baseUrl}/healthz`, {
      headers: { Origin: 'https://studio.example' },
    });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://studio.example');

    const denied = await fetch(`${baseUrl}/healthz`, {
      headers: { Origin: 'https://other.example' },
    });
    assert.equal(denied.status, 403);
  });
});

test('unknown routes return an explicit 404', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/missing`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'Route introuvable.' });
  });
});

test('malformed JSON is reported as a client error', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid',
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Requête invalide.' });
  });
});

test('protected auth and project routes require an access token', async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Jeton d’accès requis.' });
  });
});

test('authenticated project reads forward the user token and owner filter', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/projects`, {
      headers: { Authorization: 'Bearer test-access-token' },
    });
    assert.equal(response.status, 200);
    const result = await response.json() as {
      projects: { project_id: string }[];
    };
    assert.equal(result.projects[0].project_id, 'proj-owned');

    const authRequest = mock.requests.find((request) => request.url.includes('/auth/v1/user'));
    const projectRequest = mock.requests.find((request) =>
      request.url.includes('/rest/v1/studio_projects')
    );
    assert.equal(authRequest?.authorization, 'Bearer test-access-token');
    assert.equal(projectRequest?.authorization, 'Bearer test-access-token');
    assert.equal(
      new URL(projectRequest!.url).searchParams.get('owner_id'),
      `eq.${testUser.id}`
    );
  }, mock.clientFactory);
});

test('project writes set owner_id from the verified user, not the request', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/projects/proj-owned`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer test-access-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        project: { id: 'proj-owned', title: 'My project' },
        updatedAt: 1760000000000,
      }),
    });
    assert.equal(response.status, 200);
    const write = mock.requests.find((request) => request.method === 'POST');
    assert.ok(write);
    assert.equal((write.body as { owner_id: string }).owner_id, testUser.id);
  }, mock.clientFactory);
});

test('auth identity endpoint returns only the verified account identity', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer test-access-token' },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      user: { id: testUser.id, email: testUser.email },
    });
  }, mock.clientFactory);
});

test('project deletion is owner-scoped and stored as a tombstone', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/projects/proj-owned`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-access-token' },
    });
    assert.equal(response.status, 200);

    const deletionRequest = mock.requests.find((request) => request.method === 'PATCH');
    assert.ok(deletionRequest);
    const deletionUrl = new URL(deletionRequest.url);
    assert.equal(deletionUrl.searchParams.get('owner_id'), `eq.${testUser.id}`);
    assert.equal(deletionUrl.searchParams.get('project_id'), 'eq.proj-owned');
    assert.equal(typeof (deletionRequest.body as { deleted_at: string }).deleted_at, 'string');
  }, mock.clientFactory);
});

test('invalid project identifiers and mismatched project IDs are rejected', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/projects/not%20valid`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer test-access-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ project: { id: 'different-id' } }),
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Projet ou identifiant invalide.' });
    assert.equal(mock.requests.some((request) => request.method === 'POST'), false);
  }, mock.clientFactory);
});

test('configuration rejects wildcard CORS and invalid ports', () => {
  assert.throws(
    () => loadConfig({ FRONTEND_ORIGINS: '*', PORT: '3000' }),
    /Origine frontend invalide/
  );
  assert.throws(
    () => loadConfig({ FRONTEND_ORIGINS: 'https://studio.example', PORT: '0' }),
    /PORT doit être un entier/
  );
});

test('MCP endpoint enforces auth and returns 405 for non-POST methods', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const unauth = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
    });
    assert.equal(unauth.status, 401);

    const getRes = await fetch(`${baseUrl}/mcp`, {
      method: 'GET',
      headers: { Authorization: 'Bearer test-access-token' },
    });
    assert.equal(getRes.status, 405);
    assert.equal(getRes.headers.get('allow'), 'POST, OPTIONS');
  }, mock.clientFactory);
});

test('MCP endpoint handles initialize, tools/list, tools/call lifecycle, and validation errors', async () => {
  const mock = createMockSupabaseFactory();
  await withServer(async (baseUrl) => {
    const call = async (body: unknown) => {
      const res = await fetch(`${baseUrl}/mcp`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-access-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      assert.equal(res.status, 200);
      return (await res.json()) as {
        id: number | string | null;
        result?: Record<string, unknown>;
        error?: { code: number; message: string };
      };
    };

    const init = await call({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    });
    assert.equal(init.result?.protocolVersion, '2025-03-26');

    const tools = await call({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const toolNames = (tools.result?.tools as { name: string }[]).map((t) => t.name);
    assert.ok(toolNames.includes('create_project'));
    assert.ok(toolNames.includes('add_camera_shot'));
    assert.ok(toolNames.includes('replace_camera_shot'));

    const created = await call({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'create_project',
        arguments: { projectId: 'proj-mcp-1', title: 'Histoire MCP', format: '9:16' },
      },
    });
    assert.equal(created.result?.isError, false);

    const addedScene = await call({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'add_scene',
        arguments: { projectId: 'proj-mcp-1', name: 'Scène 2', scenePreset: 'concert', duration: 4 },
      },
    });
    assert.equal(addedScene.result?.isError, false);
    const sceneData = (addedScene.result?.structuredContent as { scene: { id: string; start: number; end: number } }).scene;
    assert.equal(sceneData.start, 6);
    assert.equal(sceneData.end, 10);

    const charRes = await call({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'add_character',
        arguments: { projectId: 'proj-mcp-1', name: 'Shontel' },
      },
    });
    const charId = (charRes.result?.structuredContent as { character: { id: string } }).character.id;

    const shot1 = await call({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: {
        name: 'add_camera_shot',
        arguments: { projectId: 'proj-mcp-1', sceneId: sceneData.id, type: 'wide', duration: 1.5 },
      },
    });
    const shot1Id = (shot1.result?.structuredContent as { shot: { id: string; start: number; end: number } }).shot.id;
    const shot2 = await call({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'add_camera_shot',
        arguments: { projectId: 'proj-mcp-1', sceneId: sceneData.id, type: 'extreme_closeup', duration: 1.2, targetCharId: charId },
      },
    });
    const shot2Data = (shot2.result?.structuredContent as { shot: { start: number; end: number; fov: number } }).shot;
    assert.equal(shot2Data.start, 1.5);
    assert.equal(shot2Data.end, 2.7);
    assert.equal(shot2Data.fov, 33);

    const replaced = await call({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: {
        name: 'replace_camera_shot',
        arguments: { projectId: 'proj-mcp-1', shotId: shot1Id, type: 'closeup', move: 'push_in' },
      },
    });
    assert.equal(
      (replaced.result?.structuredContent as { shot: { type: string; start: number; end: number } }).shot.type,
      'closeup'
    );
    assert.equal(
      (replaced.result?.structuredContent as { shot: { end: number } }).shot.end,
      1.5
    );

    const badArgs = await call({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: {
        name: 'add_scene',
        arguments: { projectId: 'bad id with spaces' },
      },
    });
    assert.equal(badArgs.result?.isError, true);

    const unknownMethod = await call({
      jsonrpc: '2.0',
      id: 10,
      method: 'moonbloc/does_not_exist',
    });
    assert.equal(unknownMethod.error?.code, -32601);

    const notifRes = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-access-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
    });
    assert.equal(notifRes.status, 202);
  }, mock.clientFactory);
});
