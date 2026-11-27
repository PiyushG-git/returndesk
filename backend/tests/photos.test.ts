import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { api, createInStatus, createRequest, resetDatabase } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

// A real 1x1 PNG (no camera data) and the first bytes of a JPEG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

const upload = (reference: string, file: Buffer, name = 'damage.png') =>
  api().post(`/api/return-requests/${reference}/photos`).set('X-Actor-Name', 'Asha').attach('photo', file, name);

describe('evidence photos', () => {
  it('stores a photo, lists it on the request and serves the bytes', async () => {
    const reference = await createRequest();
    const res = await upload(reference, PNG).expect(201);
    expect(res.body.data).toMatchObject({
      contentType: 'image/png',
      sizeBytes: PNG.length,
      source: 'AGENT',
      uploadedBy: 'Asha',
      camera: { hasCameraData: false },
    });
    expect(res.body.data.camera.signals[0]).toMatch(/No camera make or model/);

    const detail = await api().get(`/api/return-requests/${reference}`).expect(200);
    expect(detail.body.data.photos).toHaveLength(1);
    expect(detail.body.data.allowedActions.canAddPhotos).toBe(true);

    const image = await api().get(detail.body.data.photos[0].url).expect(200).expect('Content-Type', 'image/png');
    expect(Buffer.compare(image.body, PNG)).toBe(0);
  });

  it('checks the real file type, not the file name', async () => {
    const reference = await createRequest();
    const res = await upload(reference, Buffer.from('not really an image'), 'fake.png').expect(422);
    expect(res.body.error.details.fields.photo).toMatch(/JPEG, PNG or WebP/);
  });

  it('refuses files over 5 MB with 413', async () => {
    const reference = await createRequest();
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await upload(reference, big).expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('refuses a JSON body with 415', async () => {
    const reference = await createRequest();
    await api().post(`/api/return-requests/${reference}/photos`).send({ photo: 'x' }).expect(415);
  });

  it('allows at most 6 photos per request', async () => {
    const reference = await createRequest();
    for (let i = 0; i < 6; i++) await upload(reference, PNG).expect(201);
    const res = await upload(reference, PNG).expect(409);
    expect(res.body.error.code).toBe('PHOTO_LIMIT_REACHED');
  });

  it.each(['APPROVED', 'REJECTED', 'COMPLETED'] as const)('refuses new photos once %s', async (status) => {
    const reference = await createInStatus(status);
    const res = await upload(reference, PNG).expect(409);
    expect(res.body.error.code).toBe('REQUEST_LOCKED');
  });

  it('hides photos of removed requests', async () => {
    const reference = await createRequest();
    const { body } = await upload(reference, PNG).expect(201);
    await api().delete(`/api/return-requests/${reference}`).expect(204);
    await api().get(body.data.url).expect(404);
  });
});
