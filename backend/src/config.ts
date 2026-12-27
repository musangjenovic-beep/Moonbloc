export interface ServerConfig {
  port: number;
  frontendOrigins: string[];
  supabaseUrl: string;
  supabasePublishableKey: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const originsValue = env.FRONTEND_ORIGINS?.trim();
  if (!originsValue) {
    throw new Error('FRONTEND_ORIGINS est requis (liste d’origines séparées par des virgules).');
  }

  const frontendOrigins = originsValue.split(',').map((value) => value.trim());
  for (const origin of frontendOrigins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Origine frontend invalide : « ${origin} ».`);
    }
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== origin ||
      origin === '*'
    ) {
      throw new Error(`Origine frontend invalide : « ${origin} » doit être une origine HTTP(S) exacte.`);
    }
  }

  const portValue = env.PORT?.trim() || '3000';
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT doit être un entier compris entre 1 et 65535.');
  }

  const supabaseUrl = env.SUPABASE_URL?.trim();
  if (!supabaseUrl) {
    throw new Error('SUPABASE_URL est requis.');
  }
  let parsedSupabaseUrl: URL;
  try {
    parsedSupabaseUrl = new URL(supabaseUrl);
  } catch {
    throw new Error('SUPABASE_URL doit être une URL HTTP(S) valide.');
  }
  if (
    !['http:', 'https:'].includes(parsedSupabaseUrl.protocol) ||
    parsedSupabaseUrl.pathname !== '/' ||
    parsedSupabaseUrl.search ||
    parsedSupabaseUrl.hash ||
    parsedSupabaseUrl.username ||
    parsedSupabaseUrl.password
  ) {
    throw new Error('SUPABASE_URL doit être une URL HTTP(S) valide.');
  }

  const supabasePublishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!supabasePublishableKey) {
    throw new Error('SUPABASE_PUBLISHABLE_KEY est requis.');
  }

  return {
    port,
    frontendOrigins,
    supabaseUrl: parsedSupabaseUrl.origin,
    supabasePublishableKey,
  };
}
