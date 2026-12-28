import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { z } from 'zod';
import type { ServerConfig } from './config.js';
import { getMcpManifest, handleMcpPayload } from './mcp.js';

class OriginNotAllowedError extends Error {}
class SupabaseRequestError extends Error {}

function getClientErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const status =
    'status' in error
      ? error.status
      : 'statusCode' in error
        ? error.statusCode
        : undefined;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : null;
}

interface AuthContext {
  user: User;
  client: SupabaseClient;
}

declare global {
  namespace Express {
    interface Locals {
      auth?: AuthContext;
    }
  }
}

export type UserClientFactory = (
  url: string,
  publishableKey: string,
  accessToken: string
) => SupabaseClient;

const createUserClient: UserClientFactory = (url, publishableKey, accessToken) =>
  createClient(url, publishableKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });

const projectIdSchema = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);
const timestampSchema = z.number().int().min(0).max(8_640_000_000_000_000);
const projectWriteSchema = z.object({
  project: z.object({ id: projectIdSchema }).passthrough(),
  updatedAt: timestampSchema.optional(),
  deletedAt: timestampSchema.nullable().optional(),
}).strict();

function requireAuth(config: ServerConfig, clientFactory: UserClientFactory) {
  return asyncRoute(async (request, response, next) => {
    const authorization = request.header('authorization');
    const match = authorization?.match(/^Bearer ([^\s]+)$/i);
    if (!match) {
      response.status(401).json({ error: 'Jeton d’accès requis.' });
      return;
    }

    const client = clientFactory(
      config.supabaseUrl,
      config.supabasePublishableKey,
      match[1]
    );
    const { data, error } = await client.auth.getUser(match[1]);
    if (error) {
      if (
        typeof error.status !== 'number' ||
        error.status < 400 ||
        error.status >= 500
      ) {
        console.error('Supabase Auth indisponible :', error.status);
        next(new SupabaseRequestError('Supabase Auth indisponible.'));
        return;
      }
      response.status(401).json({ error: 'Jeton d’accès invalide ou expiré.' });
      return;
    }
    if (!data.user) {
      response.status(401).json({ error: 'Jeton d’accès invalide ou expiré.' });
      return;
    }

    response.locals.auth = { user: data.user, client };
    next();
  });
}

function asyncRoute(
  handler: (
    request: express.Request,
    response: express.Response,
    next: express.NextFunction
  ) => Promise<void>
) {
  return (
    request: express.Request,
    response: express.Response,
    next: express.NextFunction
  ) => {
    void handler(request, response, next).catch(next);
  };
}

export function createApp(
  config: ServerConfig,
  clientFactory: UserClientFactory = createUserClient
) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      origin(origin, callback) {
        if (!origin) {
          callback(null, false);
          return;
        }
        if (config.frontendOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new OriginNotAllowedError('Origine non autorisée.'));
      },
    })
  );
  app.use(express.json({ limit: '8mb' }));
  const apiRateLimiter = rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({ error: 'Trop de requêtes. Réessayez plus tard.' });
    },
  });
  app.use('/api', apiRateLimiter);
  app.use('/mcp', apiRateLimiter);

  app.get('/healthz', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  const authenticate = requireAuth(config, clientFactory);
  app.get(
    '/api/v1/auth/me',
    authenticate,
    (_request, response) => {
      const auth = response.locals.auth;
      if (!auth) {
        response.status(401).json({ error: 'Authentification requise.' });
        return;
      }
      response.json({
        user: {
          id: auth.user.id,
          email: auth.user.email ?? null,
        },
      });
    }
  );

  app.get(
    '/api/v1/projects',
    authenticate,
    asyncRoute(async (_request, response) => {
      const auth = response.locals.auth;
      if (!auth) {
        response.status(401).json({ error: 'Authentification requise.' });
        return;
      }
      const { data, error } = await auth.client
        .from('studio_projects')
        .select('project_id,payload,updated_at,deleted_at')
        .eq('owner_id', auth.user.id)
        .order('updated_at', { ascending: false });
      if (error) throw new SupabaseRequestError('Lecture Supabase impossible.');
      response.json({ projects: data });
    })
  );

  app.put(
    '/api/v1/projects/:projectId',
    authenticate,
    asyncRoute(async (request, response) => {
      const auth = response.locals.auth;
      if (!auth) {
        response.status(401).json({ error: 'Authentification requise.' });
        return;
      }
      const projectId = projectIdSchema.safeParse(request.params.projectId);
      const body = projectWriteSchema.safeParse(request.body);
      if (!projectId.success || !body.success || body.data.project.id !== projectId.data) {
        response.status(400).json({ error: 'Projet ou identifiant invalide.' });
        return;
      }
      const updatedAt = body.data.updatedAt ?? Date.now();
      const deletedAt = body.data.deletedAt;
      const { data, error } = await auth.client
        .from('studio_projects')
        .upsert(
          {
            owner_id: auth.user.id,
            project_id: projectId.data,
            payload: body.data.project,
            updated_at: new Date(updatedAt).toISOString(),
            deleted_at: deletedAt == null ? null : new Date(deletedAt).toISOString(),
          },
          { onConflict: 'owner_id,project_id' }
        )
        .select('project_id,payload,updated_at,deleted_at')
        .single();
      if (error) throw new SupabaseRequestError('Sauvegarde Supabase impossible.');
      response.json({ project: data });
    })
  );

  app.delete(
    '/api/v1/projects/:projectId',
    authenticate,
    asyncRoute(async (request, response) => {
      const auth = response.locals.auth;
      if (!auth) {
        response.status(401).json({ error: 'Authentification requise.' });
        return;
      }
      const projectId = projectIdSchema.safeParse(request.params.projectId);
      if (!projectId.success) {
        response.status(400).json({ error: 'Identifiant de projet invalide.' });
        return;
      }
      const deletedAt = new Date().toISOString();
      const { data, error } = await auth.client
        .from('studio_projects')
        .update({ deleted_at: deletedAt, updated_at: deletedAt })
        .eq('owner_id', auth.user.id)
        .eq('project_id', projectId.data)
        .select('project_id,deleted_at')
        .maybeSingle();
      if (error) throw new SupabaseRequestError('Suppression Supabase impossible.');
      if (!data) {
        response.status(404).json({ error: 'Projet introuvable.' });
        return;
      }
      response.json({ projectId: data.project_id, deletedAt: data.deleted_at });
    })
  );

  app.get('/api/v1/mcp/info', authenticate, (_request, response) => {
    response.json(getMcpManifest());
  });

  app.post(
    '/mcp',
    authenticate,
    asyncRoute(async (request, response) => {
      const auth = response.locals.auth;
      if (!auth) {
        response.status(401).json({ error: 'Authentification requise.' });
        return;
      }
      const result = await handleMcpPayload(request.body, auth);
      if (result === null) {
        response.status(202).end();
        return;
      }
      response.status(200).json(result);
    })
  );

  app.all('/mcp', (request, response, next) => {
    if (request.method === 'POST' || request.method === 'OPTIONS') {
      next();
      return;
    }
    response.setHeader('Allow', 'POST, OPTIONS');
    response.status(405).json({ error: 'Utilisez POST /mcp (transport Streamable HTTP sans état).' });
  });

  app.use((_request, response) => {
    response.status(404).json({ error: 'Route introuvable.' });
  });

  const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof OriginNotAllowedError) {
      response.status(403).json({ error: 'Origine non autorisée.' });
      return;
    }
    if (error instanceof SupabaseRequestError) {
      response.status(502).json({ error: 'Service Supabase temporairement indisponible.' });
      return;
    }

    const clientErrorStatus = getClientErrorStatus(error);
    if (clientErrorStatus !== null) {
      response
        .status(clientErrorStatus)
        .json({ error: clientErrorStatus === 413 ? 'Requête trop volumineuse.' : 'Requête invalide.' });
      return;
    }

    console.error('Erreur HTTP non gérée :', error);
    response.status(500).json({ error: 'Erreur interne du serveur.' });
  };
  app.use(handleError);

  return app;
}
