# Backend Moonbloc

Service HTTP indépendant du frontend, prévu pour Render. Le frontend reste servi par GitHub Pages.

## Développement local

Depuis `backend/` :

```sh
npm install
```

Copiez `.env.example` vers `.env`, puis définissez `FRONTEND_ORIGINS` comme une liste d’origines exactes séparées par des virgules, ainsi que `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY`. `PORT` est optionnel en local et vaut `3000` par défaut. La configuration Render devra inclure l’origine GitHub Pages réelle.

```sh
npm run build
npm test
npm start
```

`GET /healthz` contrôle le serveur. Les routes `/api/v1/auth/me` et `/api/v1/projects` exigent un jeton Supabase Bearer ; les opérations de projets utilisent le client Supabase au nom de l’utilisateur et sont protégées par les politiques RLS existantes. Les sessions studio, le WebSocket et le serveur MCP ne sont pas encore disponibles.
