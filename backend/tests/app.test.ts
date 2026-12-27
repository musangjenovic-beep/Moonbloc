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
            if (request.method === 'GET') {
              return Response.json([
                {
                  project_id: 'proj-owned',
                  payload: { id: 'proj-owned', title: 'My project' },
                  updated_at: '2026-01-01T00:00:00.000Z',
                  deleted_at: null,
                },
              ]);
            }
            if (request.method === 'POST') {
              record.body = await request.json();
              return Response.json(record.body, { status: 201 });
            }
            if (request.method === 'PATCH') {
              record.body = await request.json();
              return Response.json({
                project_id: 'proj-owned',
                deleted_at: '2026-01-02T00:00:00.000Z',
              });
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
