import { randomUUID } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { assertCanAddPhotos } from '../domain/return-request.policy.js';
import { AppError } from '../errors/app-error.js';
import type { RequestPhoto } from '../generated/prisma/client.js';
import { photoStorage } from '../storage/photo-storage.js';
import { type ActionContext, lockOrNotFound, notFound } from './return-request.service.js';
import { readCameraData, sniffImageType } from './photo-inspection.js';

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

export interface UploadedFile {
  buffer: Buffer;
  originalName: string | null;
}

/**
 * Adds an evidence photo. Same shape as every write: lock the request, check
 * the rules (not decided yet, under the photo limit), store the file, record it.
 */
export async function addPhoto(
  reference: string,
  file: UploadedFile,
  ctx: ActionContext & { source: 'AGENT' | 'CUSTOMER' },
): Promise<RequestPhoto> {
  const contentType = sniffImageType(file.buffer);
  if (!contentType) {
    throw new AppError('VALIDATION_FAILED', 'The file is not a supported image.', {
      fields: { photo: 'Upload a JPEG, PNG or WebP image.' },
    });
  }
  const metadata = await readCameraData(file.buffer);
  const now = ctx.now ?? new Date();

  return prisma.$transaction(
    async (tx) => {
      const locked = await lockOrNotFound(tx, reference);
      const count = await tx.requestPhoto.count({ where: { requestId: locked.id } });
      assertCanAddPhotos(reference, locked.status, count);

      const storageKey = `${reference}/${randomUUID()}.${EXTENSIONS[contentType]}`;
      await photoStorage.put(storageKey, file.buffer, contentType);
      return tx.requestPhoto.create({
        data: {
          requestId: locked.id,
          storageKey,
          contentType,
          sizeBytes: file.buffer.length,
          originalName: file.originalName?.slice(0, 200) ?? null,
          source: ctx.source,
          uploadedBy: ctx.actor.name,
          metadata: { ...metadata },
          createdAt: now,
        },
      });
    },
    { timeout: 20_000 }, // includes the upload to object storage
  );
}

/** Finds a photo of a visible request; removed requests and foreign photo ids are 404. */
export async function findPhoto(reference: string, photoId: number): Promise<RequestPhoto> {
  const photo = await prisma.requestPhoto.findFirst({
    where: { id: photoId, request: { reference, deletedAt: null } },
  });
  if (!photo) throw notFound(reference);
  return photo;
}

/** Either a short-lived direct URL (Supabase) or the bytes (local storage). */
export async function photoContent(
  photo: RequestPhoto,
): Promise<{ kind: 'redirect'; url: string } | { kind: 'bytes'; data: Buffer }> {
  const url = await photoStorage.signedUrl(photo.storageKey, 300);
  return url ? { kind: 'redirect', url } : { kind: 'bytes', data: await photoStorage.read(photo.storageKey) };
}

/** The image bytes of a request's photos, for the AI review. */
export async function readPhotos(photos: RequestPhoto[]) {
  return Promise.all(
    photos.map(async (photo) => ({ photo, data: await photoStorage.read(photo.storageKey) })),
  );
}
