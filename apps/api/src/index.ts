import http from 'node:http';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { ensureSeedData } from './db/seed.js';
import { createApp } from './app.js';
import { setupSocketServer } from './socket/setupSocket.js';
import { ballSimulator } from './services/ballSimulator.js';

async function bootstrap() {
  await ensureSeedData();

  const app = createApp();
  const httpServer = http.createServer(app);
  const io = setupSocketServer(httpServer);

  await ballSimulator.start();

  httpServer.listen(env.PORT, () => {
    console.log(`[api] Krikbuzz Live API listening on http://localhost:${env.PORT}`);
    console.log(`[api] Allowed origins: ${env.ALLOWED_ORIGINS.join(', ')}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[api] Received ${signal}, shutting down cleanly...`);
    await ballSimulator.stop();
    io.close();
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[api] Fatal startup error:', err);
  process.exit(1);
});
