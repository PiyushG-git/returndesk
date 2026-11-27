import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { api, createInStatus, createRequest, move, newRequestBody, REASON, resetDatabase } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe('raising a request', () => {
  it('generates the reference, starts Open and records who created it', async () => {
    const res = await api()
      .post('/api/return-requests')
      .set('X-Actor-Name', 'Asha')
      .send(newRequestBody({ orderNumber: ' ord-42 ', itemSku: 'sku-1' }))
      .expect(201);

    expect(res.body.data.reference).toMatch(/^RD-\d{6}$/);
    expect(res.headers.location).toBe(`/api/return-requests/${res.body.data.reference}`);
    expect(res.body.data).toMatchObject({ status: 'OPEN', orderNumber: 'ORD-42', itemSku: 'SKU-1' });
    expect(res.body.data.history).toEqual([
      expect.objectContaining({ type: 'CREATED', actor: { kind: 'HUMAN', name: 'Asha' } }),
    ]);
    expect(res.body.data.allowedActions).toEqual({
      transitions: ['IN_REVIEW'],
      canEdit: true,
      canRemove: true,
      canAddNote: true,
      canAddPhotos: true,
    });
  });

  it('refuses a client-supplied reference or status', async () => {
    const res = await api()
      .post('/api/return-requests')
      .send(newRequestBody({ reference: 'RD-999999', status: 'COMPLETED' }))
      .expect(422);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(Object.keys(res.body.error.details.fields)).toEqual(
      expect.arrayContaining(['reference', 'status']),
    );
  });

  it('reports every invalid field at once', async () => {
    const res = await api()
      .post('/api/return-requests')
      .send(newRequestBody({ customerEmail: 'nope', quantity: 0, reason: 'BROKEN', itemName: '' }))
      .expect(422);
    expect(Object.keys(res.body.error.details.fields).sort()).toEqual([
      'customerEmail',
      'itemName',
      'quantity',
      'reason',
    ]);
  });
});

describe('rule 1: status flow', () => {
  it.each([
    ['OPEN', 'COMPLETED'],
    ['OPEN', 'APPROVED'],
    ['OPEN', 'REJECTED'],
    ['OPEN', 'OPEN'],
    ['IN_REVIEW', 'OPEN'],
    ['APPROVED', 'REJECTED'],
    ['REJECTED', 'IN_REVIEW'],
    ['COMPLETED', 'APPROVED'],
  ] as const)('refuses %s -> %s with 409 and lists the legal moves', async (from, to) => {
    const reference = await createInStatus(from);
    const res = await move(reference, { to, resolution: to === 'APPROVED' ? 'REFUND' : undefined }).expect(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
    expect(res.body.error.details.from).toBe(from);
    expect(Array.isArray(res.body.error.details.allowed)).toBe(true);
  });

  it('walks the full happy path and records each move', async () => {
    const reference = await createInStatus('COMPLETED');
    const res = await api().get(`/api/return-requests/${reference}`).expect(200);
    expect(res.body.data.history.map((e: { type: string; toStatus: string | null }) => e.toStatus)).toEqual([
      null,
      'IN_REVIEW',
      'APPROVED',
      'COMPLETED',
    ]);
    expect(res.body.data.allowedActions.transitions).toEqual([]);
  });
});

describe('rule 2: approval needs a resolution', () => {
  it.each([
    [{}, 'resolution'],
    [{ resolution: 'REFUND' }, 'refundAmount'],
    [{ resolution: 'REFUND', refundAmount: 0 }, 'refundAmount'],
    [{ resolution: 'REFUND', refundAmount: '-5' }, 'refundAmount'],
    [{ resolution: 'REFUND', refundAmount: '12.345' }, 'refundAmount'],
    [{ resolution: 'STORE_CREDIT', refundAmount: '100' }, 'refundAmount'],
  ])('refuses approval %j with 422 on %s', async (payload, field) => {
    const reference = await createInStatus('IN_REVIEW');
    const res = await move(reference, { to: 'APPROVED', ...payload }).expect(422);
    expect(res.body.error.details.fields).toHaveProperty(field);
  });

  it('approves a refund and keeps the resolution through completion', async () => {
    const reference = await createInStatus('IN_REVIEW');
    const approved = await move(reference, { to: 'APPROVED', resolution: 'REFUND', refundAmount: 1499.5, decisionReason: REASON }).expect(200);
    expect(approved.body.data).toMatchObject({ status: 'APPROVED', resolution: 'REFUND', refundAmount: '1499.50' });

    const completed = await move(reference, { to: 'COMPLETED' }).expect(200);
    expect(completed.body.data).toMatchObject({ resolution: 'REFUND', refundAmount: '1499.50' });
  });

  it('refuses a resolution on any move other than approval', async () => {
    const reference = await createInStatus('IN_REVIEW');
    await move(reference, { to: 'REJECTED', resolution: 'REFUND' }).expect(422);
  });
});

describe('rule 3: one live request per item', () => {
  it('refuses a second live request for the same order and item, ignoring case and spaces', async () => {
    const first = await createRequest({ orderNumber: 'ORD-7', itemSku: 'DESK-1' });
    const res = await api()
      .post('/api/return-requests')
      .send(newRequestBody({ orderNumber: ' ord-7', itemSku: 'desk-1 ' }))
      .expect(409);
    expect(res.body.error.code).toBe('DUPLICATE_LIVE_REQUEST');
    expect(res.body.error.details.existingReference).toBe(first);
  });

  it.each(['IN_REVIEW', 'APPROVED'] as const)('a %s request still blocks a new one', async (status) => {
    await createInStatus(status, { orderNumber: 'ORD-8', itemSku: 'LAMP' });
    await api().post('/api/return-requests').send(newRequestBody({ orderNumber: 'ORD-8', itemSku: 'LAMP' })).expect(409);
  });

  it.each(['REJECTED', 'COMPLETED'] as const)('allows a new request once the earlier one is %s', async (status) => {
    await createInStatus(status, { orderNumber: 'ORD-9', itemSku: 'LAMP' });
    await api().post('/api/return-requests').send(newRequestBody({ orderNumber: 'ORD-9', itemSku: 'LAMP' })).expect(201);
  });

  it('lets exactly one of five simultaneous identical creates through', async () => {
    const body = newRequestBody({ orderNumber: 'ORD-RACE', itemSku: 'SOFA' });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => api().post('/api/return-requests').send(body)),
    );
    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    expect(await prisma.returnRequest.count({ where: { orderNumber: 'ORD-RACE' } })).toBe(1);
  });

  it('applies to edits too', async () => {
    await createRequest({ orderNumber: 'ORD-10', itemSku: 'MAT' });
    const other = await createRequest({ orderNumber: 'ORD-11', itemSku: 'MAT' });
    const res = await api().patch(`/api/return-requests/${other}`).send({ orderNumber: 'ord-10' }).expect(409);
    expect(res.body.error.code).toBe('DUPLICATE_LIVE_REQUEST');
  });
});

describe('rule 4: locked once decided', () => {
  it('corrects details while undecided and records what changed', async () => {
    const reference = await createInStatus('IN_REVIEW');
    const res = await api()
      .patch(`/api/return-requests/${reference}`)
      .send({ customerEmail: 'NEW@example.com', quantity: 2 })
      .expect(200);
    expect(res.body.data).toMatchObject({ customerEmail: 'new@example.com', quantity: 2 });
    expect(res.body.data.history.at(-1)).toMatchObject({
      type: 'DETAILS_CORRECTED',
      changes: { customerEmail: { from: 'priya@example.com', to: 'new@example.com' }, quantity: { from: 1, to: 2 } },
    });
  });

  it.each(['APPROVED', 'REJECTED', 'COMPLETED'] as const)('refuses edits once %s', async (status) => {
    const reference = await createInStatus(status);
    const res = await api().patch(`/api/return-requests/${reference}`).send({ customerName: 'Someone' }).expect(409);
    expect(res.body.error.code).toBe('REQUEST_LOCKED');
  });

  it('never lets PATCH change the status', async () => {
    const reference = await createRequest();
    const res = await api().patch(`/api/return-requests/${reference}`).send({ status: 'COMPLETED' }).expect(422);
    expect(res.body.error.details.fields.status).toMatch(/transitions/);
  });

  it('still accepts notes on decided requests, in order, with the author', async () => {
    const reference = await createInStatus('COMPLETED');
    await api().post(`/api/return-requests/${reference}/notes`).set('X-Actor-Name', 'Asha').send({ body: 'First' }).expect(201);
    await api().post(`/api/return-requests/${reference}/notes`).send({ body: 'Second' }).expect(201);
    const res = await api().get(`/api/return-requests/${reference}/notes`).expect(200);
    expect(res.body.data.map((n: { body: string; author: string | null }) => [n.body, n.author])).toEqual([
      ['First', 'Asha'],
      ['Second', null],
    ]);
  });

  it('serialises two simultaneous approvals: one wins, one is refused', async () => {
    const reference = await createInStatus('IN_REVIEW');
    const [a, b] = await Promise.all([
      move(reference, { to: 'APPROVED', resolution: 'REFUND', refundAmount: '10', decisionReason: REASON }),
      move(reference, { to: 'APPROVED', resolution: 'REPLACEMENT', decisionReason: REASON }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const events = await prisma.requestEvent.count({ where: { type: 'STATUS_CHANGED', toStatus: 'APPROVED' } });
    expect(events).toBe(1);
  });
});

describe('rule 5: removal', () => {
  it.each(['IN_REVIEW', 'APPROVED', 'COMPLETED'] as const)('refuses to remove a %s request', async (status) => {
    const reference = await createInStatus(status);
    const res = await api().delete(`/api/return-requests/${reference}`).expect(409);
    expect(res.body.error.code).toBe('NOT_REMOVABLE');
  });

  it.each(['OPEN', 'REJECTED'] as const)('removes a %s request from the desk but keeps the record', async (status) => {
    const reference = await createInStatus(status);
    await api().delete(`/api/return-requests/${reference}`).expect(204);

    await api().get(`/api/return-requests/${reference}`).expect(404);
    await api().delete(`/api/return-requests/${reference}`).expect(404);
    await api().post(`/api/return-requests/${reference}/notes`).send({ body: 'hello' }).expect(404);
    await move(reference, { to: 'IN_REVIEW' }).expect(404);
    const list = await api().get('/api/return-requests').expect(200);
    expect(list.body.meta.total).toBe(0);

    const row = await prisma.returnRequest.findUnique({ where: { reference } });
    expect(row?.deletedAt).toBeInstanceOf(Date);
  });

  it('a removed request no longer blocks a new one for the same item', async () => {
    const reference = await createRequest({ orderNumber: 'ORD-12', itemSku: 'RUG' });
    await api().delete(`/api/return-requests/${reference}`).expect(204);
    await api().post('/api/return-requests').send(newRequestBody({ orderNumber: 'ORD-12', itemSku: 'RUG' })).expect(201);
  });
});
