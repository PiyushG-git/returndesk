import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';

const server = createApp().listen(env.PORT, () => {
  console.log(`ReturnDesk API listening on http://localhost:${env.PORT}`);
});

// Let in-flight requests finish when the platform stops the process.
function shutdown(signal: NodeJS.Signals) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
