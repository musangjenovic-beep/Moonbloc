import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const server = createServer(createApp(config));

server.on('error', (error) => {
  console.error('Échec du démarrage du backend Moonbloc :', error);
  process.exitCode = 1;
});

server.listen(config.port, '0.0.0.0', () => {
  console.info(`Backend Moonbloc à l’écoute sur le port ${config.port}.`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close((error) => {
      if (error) {
        console.error('Échec de l’arrêt du backend Moonbloc :', error);
        process.exitCode = 1;
      }
    });
  });
}
