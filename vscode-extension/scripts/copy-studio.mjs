import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '../../dist');
const targetDir = path.resolve(__dirname, '../media/studio');

if (!fs.existsSync(distDir)) {
  console.error('Dossier dist/ introuvable. Lancez d’abord "npm run build" à la racine du projet.');
  process.exit(1);
}

fs.rmSync(targetDir, { recursive: true, force: true });
fs.mkdirSync(targetDir, { recursive: true });
fs.cpSync(distDir, targetDir, { recursive: true, force: true });
console.log(`Studio Moonbloc copié dans ${targetDir}`);
