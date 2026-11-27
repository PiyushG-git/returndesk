import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

export const app = createApp();
export const api = () => request(app);

/** Empties every table between tests. TRUNCATE is allowed; row-level DELETE is blocked by triggers. */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE request_notes, request_events, return_requests RESTART IDENTITY CASCADE',
  );
}

let counter = 0;

/** A valid create body; each call uses a new order number unless one is given. */
export function newRequestBody(overrides: Record<string, unknown> = {}) {
  counter += 1;
  return {
    customerName: 'Priya Sharma',
    customerEmail: 'priya@example.com',
    customerPhone: '+91 98765 43210',
    orderNumber: `ORD-${1000 + counter}`,
    itemSku: 'CHAIR-ERGO',
    itemName: 'Ergonomic Chair',
    quantity: 1,
    reason: 'DAMAGED',
    ...overrides,
  };
}

/** Creates a request through the API and returns its reference. */
export async function createRequest(overrides: Record<string, unknown> = {}): Promise<string> {
  const res = await api().post('/api/return-requests').send(newRequestBody(overrides)).expect(201);
  return res.body.data.reference;
}

/** A customer-facing reason long enough to pass the rule. */
export const REASON = 'Damage confirmed from the photos you sent.';

export function move(reference: string, body: Record<string, unknown>) {
  return api().post(`/api/return-requests/${reference}/transitions`).send(body);
}

/** Walks a new request to the given status through legal moves only. */
export async function createInStatus(
  status: 'OPEN' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'COMPLETED',
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const reference = await createRequest(overrides);
  if (status === 'OPEN') return reference;
  await move(reference, { to: 'IN_REVIEW' }).expect(200);
  if (status === 'IN_REVIEW') return reference;
  if (status === 'REJECTED') {
    await move(reference, { to: 'REJECTED', decisionReason: REASON }).expect(200);
    return reference;
  }
  await move(reference, { to: 'APPROVED', resolution: 'REPLACEMENT', decisionReason: REASON }).expect(200);
  if (status === 'APPROVED') return reference;
  await move(reference, { to: 'COMPLETED' }).expect(200);
  return reference;
}
