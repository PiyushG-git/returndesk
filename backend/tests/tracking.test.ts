import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { api, createInStatus, createRequest, move, REASON, resetDatabase } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

async function tokenOf(reference: string): Promise<string> {
  const res = await api().get(`/api/return-requests/${reference}`).expect(200);
  return res.body.data.trackingToken;
}

describe('decision reason (shown to the customer)', () => {
  it.each(['APPROVED', 'REJECTED'] as const)('is required to move to %s', async (to) => {
    const reference = await createInStatus('IN_REVIEW');
    const body =
      to === 'APPROVED' ? { to, resolution: 'REPLACEMENT', decisionReason: 'ok' } : { to, decisionReason: 'ok' };
    const res = await move(reference, body).expect(422);
    expect(res.body.error.details.fields.decisionReason).toMatch(/at least 10/);
  });

  it('is refused on moves that are not decisions', async () => {
    const reference = await createRequest();
    await move(reference, { to: 'IN_REVIEW', decisionReason: REASON }).expect(422);
  });

  it('is stored and returned with the request', async () => {
    const reference = await createInStatus('IN_REVIEW');
    const res = await move(reference, { to: 'REJECTED', decisionReason: 'Bought more than 30 days ago.' }).expect(200);
    expect(res.body.data.decisionReason).toBe('Bought more than 30 days ago.');
  });
});

describe('customer tracking link', () => {
  it('shows status and progress but no internal details', async () => {
    const reference = await createRequest();
    await api().post(`/api/return-requests/${reference}/notes`).send({ body: 'Internal: suspicious' }).expect(201);
    const token = await tokenOf(reference);
    expect(token).toMatch(/^[0-9a-f]{32}$/);

    const res = await api().get(`/api/track/${token}`).expect(200);
    expect(res.body.data).toMatchObject({
      reference,
      status: 'OPEN',
      decision: null,
      canAddPhotos: true,
      canGiveFeedback: false,
    });
    expect(res.body.data.progress).toEqual([expect.objectContaining({ status: 'OPEN' })]);
    const text = JSON.stringify(res.body);
    expect(text).not.toContain('Internal: suspicious');
    expect(text).not.toContain('priya@example.com');
  });

  it('shows the decision and its reason once decided', async () => {
    const reference = await createInStatus('APPROVED');
    const res = await api().get(`/api/track/${await tokenOf(reference)}`).expect(200);
    expect(res.body.data.decision).toEqual({ resolution: 'REPLACEMENT', refundAmount: null, reason: REASON });
    expect(res.body.data.canGiveFeedback).toBe(true);
  });

  it('404s unknown, malformed or removed links', async () => {
    await api().get('/api/track/not-a-token').expect(404);
    await api().get(`/api/track/${'0'.repeat(32)}`).expect(404);
    const reference = await createRequest();
    const token = await tokenOf(reference);
    await api().delete(`/api/return-requests/${reference}`).expect(204);
    const res = await api().get(`/api/track/${token}`).expect(404);
    expect(res.body.error.code).toBe('TRACKING_NOT_FOUND');
  });

  it('lets the customer add photos before the decision, marked as theirs', async () => {
    const reference = await createRequest();
    const token = await tokenOf(reference);
    const upload = await api().post(`/api/track/${token}/photos`).attach('photo', PNG, 'mine.png').expect(201);
    await api().get(upload.body.data.url).expect(200).expect('Content-Type', 'image/png');

    const detail = await api().get(`/api/return-requests/${reference}`).expect(200);
    expect(detail.body.data.photos[0]).toMatchObject({ source: 'CUSTOMER', uploadedBy: 'Customer' });
  });
});

describe('customer feedback', () => {
  it('is refused before a decision', async () => {
    const token = await tokenOf(await createInStatus('IN_REVIEW'));
    const res = await api().post(`/api/track/${token}/feedback`).send({ rating: 5 }).expect(409);
    expect(res.body.error.code).toBe('FEEDBACK_NOT_ALLOWED');
  });

  it('is accepted once after the decision and shown to the agent', async () => {
    const reference = await createInStatus('REJECTED');
    const token = await tokenOf(reference);
    await api().post(`/api/track/${token}/feedback`).send({ rating: 2, comment: ' Fair, but slow. ' }).expect(201);

    const again = await api().post(`/api/track/${token}/feedback`).send({ rating: 5 }).expect(409);
    expect(again.body.error.code).toBe('FEEDBACK_ALREADY_GIVEN');

    const detail = await api().get(`/api/return-requests/${reference}`).expect(200);
    expect(detail.body.data.feedback).toMatchObject({ rating: 2, comment: 'Fair, but slow.' });
    const view = await api().get(`/api/track/${token}`).expect(200);
    expect(view.body.data.canGiveFeedback).toBe(false);
  });

  it.each([{ rating: 0 }, { rating: 6 }, { rating: 4.5 }, {}])('validates the rating %j', async (body) => {
    const token = await tokenOf(await createInStatus('COMPLETED'));
    await api().post(`/api/track/${token}/feedback`).send(body).expect(422);
  });
});
