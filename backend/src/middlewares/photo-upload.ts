import type { RequestHandler } from 'express';
import multer from 'multer';
import { AppError } from '../errors/app-error.js';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0 },
}).single('photo');

/** Accepts one multipart field named "photo" (max 5 MB) and turns multer's errors into API errors. */
export const singlePhoto: RequestHandler = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    next(new AppError('UNSUPPORTED_MEDIA_TYPE', 'Send the photo as multipart/form-data in a field named "photo".'));
    return;
  }
  upload(req, res, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      next(
        error.code === 'LIMIT_FILE_SIZE'
          ? new AppError('PAYLOAD_TOO_LARGE', 'Each photo can be at most 5 MB.')
          : new AppError('VALIDATION_FAILED', 'Send exactly one file in a field named "photo".', {
              fields: { photo: error.message },
            }),
      );
      return;
    }
    if (error) {
      next(error);
      return;
    }
    if (!req.file) {
      next(new AppError('VALIDATION_FAILED', 'No photo was sent.', { fields: { photo: 'Choose an image to upload.' } }));
      return;
    }
    next();
  });
};
