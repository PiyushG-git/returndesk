import { Router } from 'express';
import * as healthController from '../controllers/health.controller.js';
import * as metaController from '../controllers/meta.controller.js';
import * as photos from '../controllers/photo.controller.js';
import * as requests from '../controllers/return-request.controller.js';
import * as tracking from '../controllers/tracking.controller.js';
import * as ai from '../controllers/ai.controller.js';
import * as assistant from '../controllers/assistant.controller.js';
import { methodNotAllowed, requireJsonBody } from '../middlewares/http-guards.js';
import { singlePhoto } from '../middlewares/photo-upload.js';

/** Every API route, mounted under /api by app.ts. Routes only wire URLs to controllers. */
export const apiRouter = Router();

apiRouter.route('/health').get(healthController.show).all(methodNotAllowed(['GET']));
apiRouter.route('/meta').get(metaController.show).all(methodNotAllowed(['GET']));

apiRouter
  .route('/return-requests')
  .get(requests.list)
  .post(requireJsonBody, requests.create)
  .all(methodNotAllowed(['GET', 'POST']));

apiRouter
  .route('/return-requests/:reference')
  .get(requests.show)
  .patch(requireJsonBody, requests.update)
  .delete(requests.remove)
  .all(methodNotAllowed(['GET', 'PATCH', 'DELETE']));

apiRouter
  .route('/return-requests/:reference/transitions')
  .post(requireJsonBody, requests.transition)
  .all(methodNotAllowed(['POST']));

apiRouter
  .route('/return-requests/:reference/photos')
  .post(singlePhoto, photos.upload)
  .all(methodNotAllowed(['POST']));

apiRouter
  .route('/return-requests/:reference/photos/:photoId/content')
  .get(photos.content)
  .all(methodNotAllowed(['GET']));

apiRouter
  .route('/return-requests/:reference/ai-review')
  .post(ai.review)
  .all(methodNotAllowed(['POST']));

apiRouter
  .route('/return-requests/:reference/notes')
  .get(requests.listNotes)
  .post(requireJsonBody, requests.addNote)
  .all(methodNotAllowed(['GET', 'POST']));

// Customer tracking link: read-only status and decision, plus photos and feedback.
apiRouter.route('/track/:token').get(tracking.show).all(methodNotAllowed(['GET']));
apiRouter.route('/track/:token/photos').post(singlePhoto, tracking.uploadPhoto).all(methodNotAllowed(['POST']));
apiRouter
  .route('/track/:token/photos/:photoId/content')
  .get(tracking.photoContent)
  .all(methodNotAllowed(['GET']));
apiRouter
  .route('/track/:token/feedback')
  .post(requireJsonBody, tracking.giveFeedback)
  .all(methodNotAllowed(['POST']));

// AI helper: plan (read-only) and execute (after the agent confirms).
apiRouter.route('/assistant/plan').post(requireJsonBody, assistant.plan).all(methodNotAllowed(['POST']));
apiRouter.route('/assistant/execute').post(requireJsonBody, assistant.execute).all(methodNotAllowed(['POST']));
