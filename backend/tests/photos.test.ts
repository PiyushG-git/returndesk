import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { api, createInStatus, createRequest, resetDatabase } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

// A real 1x1 PNG (no camera data).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

async function tokenOf(reference: string): Promise<string> {
  return (await api().get(`/api/return-requests/${reference}`).expect(200)).body.data.trackingToken;
}

/** Customers upload photos of the item's condition through their tracking link. */
const upload = (token: string, file: Buffer, name = 'condition.png') =>
  api().post(`/api/track/${token}/photos`).attach('photo', file, name);

describe('condition photos (uploaded by the customer, verified by the agent)', () => {
  it('stores the photo and shows it to the agent with its camera data', async () => {
    const reference = await createRequest();
    await upload(await tokenOf(reference), PNG).expect(201);

    const detail = await api().get(`/api/return-requests/${reference}`).expect(200);
    const [photo] = detail.body.data.photos;
    expect(photo).toMatchObject({
      contentType: 'image/png',
      sizeBytes: PNG.length,
      source: 'CUSTOMER',
      uploadedBy: 'Customer',
      camera: { hasCameraData: false },
    });
    expect(photo.camera.signals[0]).toMatch(/No camera make or model/);

    const image = await api().get(photo.url).expect(200).expect('Content-Type', 'image/png');
    expect(Buffer.compare(image.body, PNG)).toBe(0);
  });

  it('has no agent upload endpoint: agents only view photos', async () => {
    const reference = await createRequest();
    await api().post(`/api/return-requests/${reference}/photos`).attach('photo', PNG, 'x.png').expect(404);
  });

  it('checks the real file type, not the file name', async () => {
    const reference = await createRequest();
    const res = await upload(await tokenOf(reference), Buffer.from('not really an image'), 'fake.png').expect(422);
    expect(res.body.error.details.fields.photo).toMatch(/JPEG, PNG or WebP/);
  });

  it('refuses files over 5 MB with 413', async () => {
    const reference = await createRequest();
    const res = await upload(await tokenOf(reference), Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)])).expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('refuses a JSON body with 415', async () => {
    const reference = await createRequest();
    await api().post(`/api/track/${await tokenOf(reference)}/photos`).send({ photo: 'x' }).expect(415);
  });

  it('allows at most 6 photos per request', async () => {
    const reference = await createRequest();
    const token = await tokenOf(reference);
    for (let i = 0; i < 6; i++) await upload(token, PNG).expect(201);
    const res = await upload(await tokenOf(reference), PNG).expect(409);
    expect(res.body.error.code).toBe('PHOTO_LIMIT_REACHED');
  });

  it.each(['APPROVED', 'REJECTED', 'COMPLETED'] as const)('refuses new photos once %s', async (status) => {
    const reference = await createInStatus(status);
    const res = await upload(await tokenOf(reference), PNG).expect(409);
    expect(res.body.error.code).toBe('REQUEST_LOCKED');
  });

  it('hides photos of removed requests', async () => {
    const reference = await createRequest();
    await upload(await tokenOf(reference), PNG).expect(201);
    const url = (await api().get(`/api/return-requests/${reference}`)).body.data.photos[0].url;
    await api().delete(`/api/return-requests/${reference}`).expect(204);
    await api().get(url).expect(404);
  });
});
