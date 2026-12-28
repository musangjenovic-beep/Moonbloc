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

`GET /healthz` contrôle le serveur. Les routes `/api/v1/auth/me`, `/api/v1/projects`, `/api/v1/mcp/info` et `POST /mcp` exigent un jeton Supabase Bearer ; les opérations de projets utilisent le client Supabase au nom de l’utilisateur et sont protégées par les politiques RLS existantes.

## Serveur MCP (Streamable HTTP)

Le backend expose un serveur MCP sans état (JSON-RPC 2.0, versions `2025-03-26` et `2024-11-05`) sur `POST /mcp`.

- `initialize`, `ping`, `notifications/initialized`
- `tools/list` / `tools/call` : `list_projects`, `get_project`, `create_project`, `delete_project`, `update_project_settings`, `add_scene`, `update_scene`, `add_character`, `add_action_clip`, `add_camera_shot`, `replace_camera_shot`, `add_subtitle`, `add_vfx_clip`
- `resources/list` / `resources/read` : `moonbloc://schema/enums`, `moonbloc://projects/{projectId}`
- `prompts/list` / `prompts/get` : `build_short_story`

Exemple de configuration client MCP :

```json
{
  "mcpServers": {
    "moonbloc": {
      "url": "https://votre-backend-moonbloc.onrender.com/mcp",
      "transport": "streamable-http",
      "headers": {
        "Authorization": "Bearer <VOTRE_JETON_SUPABASE>"
      }
    }
  }
}
```

