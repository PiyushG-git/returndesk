import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma.js';
import { api, createInStatus, createRequest, resetDatabase } from './helpers.js';

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe('finding requests (all in SQL)', () => {
  async function seedList() {
    const customer = (customerName: string, customerEmail: string) => ({ customerName, customerEmail });
    await createRequest({ ...customer('Priya Sharma', 'ps@example.com'), orderNumber: 'ORD-100', reason: 'DAMAGED' });
    await createInStatus('IN_REVIEW', {
      ...customer('Rahul Verma', 'rahul@example.com'),
      orderNumber: 'ORD-200',
      reason: 'SIZE_ISSUE',
    });
    await createInStatus('REJECTED', { ...customer('Priya Nair', 'pn@example.com'), orderNumber: 'ORD-300', reason: 'DAMAGED' });
    await createRequest({ ...customer('Aman 50%_off', 'aman@example.com'), orderNumber: 'ORD-400', reason: 'CHANGED_MIND' });
  }

  it('searches reference, order and customer, case-insensitively and by fragment', async () => {
    await seedList();
    const byName = await api().get('/api/return-requests?q=priya').expect(200);
    expect(byName.body.meta.total).toBe(2);
    const byOrder = await api().get('/api/return-requests?q=ord-20').expect(200);
    expect(byOrder.body.data.map((r: { orderNumber: string }) => r.orderNumber)).toEqual(['ORD-200']);
    const byReference = await api().get('/api/return-requests?q=rd-000001').expect(200);
    expect(byReference.body.meta.total).toBe(1);
  });

  it('treats % and _ in the search as plain characters', async () => {
    await seedList();
    const res = await api().get(`/api/return-requests?q=${encodeURIComponent('50%_')}`).expect(200);
    expect(res.body.data.map((r: { customerName: string }) => r.customerName)).toEqual(['Aman 50%_off']);
  });

  it('combines search, status and reason filters, sort and paging', async () => {
    await seedList();
    const res = await api()
      .get('/api/return-requests?q=priya&status=OPEN,REJECTED&reason=DAMAGED&sort=customerName&order=asc&pageSize=1&page=2')
      .expect(200);
    expect(res.body.meta).toEqual({ page: 2, pageSize: 1, total: 2, totalPages: 2 });
    expect(res.body.data[0].customerName).toBe('Priya Sharma');
  });

  it('returns an empty page (not an error) when nothing matches', async () => {
    const res = await api().get('/api/return-requests?q=nobody').expect(200);
    expect(res.body).toEqual({ data: [], meta: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
  });

  it.each([
    'sort=password',
    'order=sideways',
    'page=0',
    'page=abc',
    'pageSize=1000',
    'status=LOST',
    'reason=BORED',
  ])('refuses ?%s with 400 INVALID_QUERY', async (query) => {
    const res = await api().get(`/api/return-requests?${query}`).expect(400);
    expect(res.body.error.code).toBe('INVALID_QUERY');
  });
});

describe('honest errors', () => {
  it('404s unknown routes as JSON, not HTML', async () => {
    const res = await api().get('/api/nope').expect(404).expect('Content-Type', /json/);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('404s references that cannot exist without touching the database', async () => {
    const res = await api().get('/api/return-requests/abc').expect(404);
    expect(res.body.error.code).toBe('REQUEST_NOT_FOUND');
  });

  it('405s unsupported methods and says which are allowed', async () => {
    const res = await api().put('/api/return-requests').send({}).expect(405);
    expect(res.headers.allow).toBe('GET, POST');
  });

  it('400s malformed JSON', async () => {
    const res = await api()
      .post('/api/return-requests')
      .set('Content-Type', 'application/json')
      .send('{"customerName": ')
      .expect(400);
    expect(res.body.error.code).toBe('MALFORMED_JSON');
  });

  it('415s bodies that are not JSON', async () => {
    const res = await api().post('/api/return-requests').set('Content-Type', 'text/plain').send('hello').expect(415);
    expect(res.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('lists enum values and labels for the UI', async () => {
    const res = await api().get('/api/meta').expect(200);
    expect(res.body.data.statuses[0]).toEqual({ value: 'OPEN', label: 'Open', next: ['IN_REVIEW'] });
    expect(res.body.data.reasons).toHaveLength(5);
  });
});
