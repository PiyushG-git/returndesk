import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/error-handler.js';
import { notFoundHandler } from './middlewares/not-found.js';
import { apiRouter } from './routes/index.js';

/**
 * Builds the Express app without starting a server, so tests can drive it
 * in-process and server.ts stays responsible only for listening.
 */
export function createApp() {
  const app = express();

  // Photos are shown by the frontend on another origin, so allow cross-origin <img> loads.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.CORS_ORIGINS, exposedHeaders: ['Location'] }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
