# Extension VS Code — Moonbloc Aperçu & MCP

Cette extension permet de **visualiser en direct** les vidéos Moonbloc créées ou modifiées par votre assistant IA branché en MCP dans VS Code, de **capturer une image** pour que l’IA voie le rendu, de **télécharger le projet JSON / ouvrir l’export vidéo**, et d’**envoyer des demandes de modification à votre IA** directement depuis la fenêtre d’aperçu.

## Démarrage rapide

1. Ouvrez le dossier `vscode-extension/` dans VS Code et appuyez sur **F5** (lance l’extension en mode développement).
2. Dans votre dossier de projet :
   - Lancez la commande **`Moonbloc : Configurer MCP dans VS Code`** → crée `.vscode/mcp.json` prêt à l’emploi (aucun serveur externe requis).
   - Lancez **`Moonbloc : Ouvrir l’aperçu 3D`** → ouvre le panneau d’aperçu synchronisé en direct avec `project.moonbloc.json`.
3. (Optionnel) Pour embarquer le moteur 3D Three.js complet dans la Webview :
   - À la racine de Moonbloc : `npm run build`
   - Dans `vscode-extension/` : `npm run copy-studio`
   - Vous pouvez aussi définir le réglage **`moonbloc.studioUrl`** vers votre instance Moonbloc déployée.

## Flux avec votre IA connectée au MCP

1. Demandez à votre IA dans VS Code de créer une histoire dans Moonbloc via les outils MCP (`create_project`, `add_scene`, `add_character`, `add_camera_shot`, `add_action_clip`, `add_subtitle`, `add_vfx_clip`).
2. Dès que le fichier `.moonbloc.json` change, **l’aperçu VS Code se met à jour instantanément**.
3. Cliquez sur **Capturer pour l’IA** pour enregistrer `.moonbloc-preview.png` → l’IA peut appeler l’outil MCP `get_preview_image` et **voir réellement le rendu**.
4. Pour demander un ajustement, tapez votre demande dans la barre **« Envoyer à l’IA »** en bas de l’aperçu : la demande (avec le fichier, la scène et le plan actifs) part dans le chat IA de VS Code (et est copiée dans le presse-papiers pour Cursor / Claude / autres clients MCP).

## Tests

```sh
cd vscode-extension
npm test
```
