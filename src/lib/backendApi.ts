import { supabaseClient } from './supabase';

const backendUrl = import.meta.env.VITE_BACKEND_URL?.trim() ?? '';

function getBackendOrigin(): string {
  if (!backendUrl) {
    throw new Error('VITE_BACKEND_URL n’est pas configuré.');
  }

  let url: URL;
  try {
    url = new URL(backendUrl);
  } catch {
    throw new Error('VITE_BACKEND_URL doit être une URL HTTP(S) valide.');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password ||
    (import.meta.env.PROD && url.protocol !== 'https:')
  ) {
    throw new Error('VITE_BACKEND_URL doit être une origine HTTP(S) valide.');
  }
  return url.origin;
}

function getErrorMessage(value: unknown): string | null {
  if (!value || typeof value !== 'object' || !('error' in value)) return null;
  return typeof value.error === 'string' ? value.error : null;
}

export async function requestBackend(
  ownerId: string,
  path: string,
  init: RequestInit = {}
): Promise<unknown> {
  if (!supabaseClient) {
    throw new Error('Supabase n’est pas configuré.');
  }
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    throw new Error('Connectez-vous pour accéder à vos projets.');
  }
  if (data.session.user.id !== ownerId) {
    throw new Error('La session Supabase ne correspond pas à cet utilisateur.');
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${data.session.access_token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${getBackendOrigin()}/api/v1${path}`, {
    ...init,
    headers,
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`Le backend a renvoyé une réponse invalide (HTTP ${response.status}).`);
  }

  const result: unknown = await response.json();
  if (!response.ok) {
    throw new Error(
      getErrorMessage(result) ?? `La requête backend a échoué (HTTP ${response.status}).`
    );
  }
  return result;
}
