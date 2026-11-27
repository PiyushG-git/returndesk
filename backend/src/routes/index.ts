import { Router } from 'express';
import * as healthController from '../controllers/health.controller.js';

/** Every API route, mounted under /api by app.ts. Routes only wire URLs to controllers. */
export const apiRouter = Router();

apiRouter.get('/health', healthController.show);
