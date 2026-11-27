import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type AiClient, setAiClientForTests } from '../src/ai/ai-client.js';
import { prisma } from '../src/config/prisma.js';
import { api, createInStatus, createRequest, REASON, resetDatabase } from './helpers.js';

/** A scripted stand-in for the model: returns the queued answers in order and records what it was asked. */
function fakeAi(...answers: unknown[]) {
  const calls: Array<{ name: string; user: unknown }> = [];
  const client: AiClient = {
    model: 'fake/model',
    async completeJson({ name, user, schema }) {
      calls.push({ name, user });
      return { value: schema.parse(answers.shift()), sawImages: true };
    },
  };
  setAiClientForTests(client);
  return calls;
}

const plan = (overrides: Record<string, unknown>) => ({
  intent: 'unknown',
  reference: null,
  searchText: null,
  statuses: null,
  resolution: null,
  refundAmount: null,
  decisionReason: null,
  note: null,
  ...overrides,
});

const review = (overrides: Record<string, unknown> = {}) => ({
  recommendation: 'APPROVE',
  confidence: 'high',
  summary: 'The photo shows a cracked chair base, matching the damage claim.',
  suggestedResolution: 'REPLACEMENT',
  suggestedRefundAmount: '999.00',
  customerMessage: 'Your photo confirms the damage, so we approved a replacement.',
  photoAssessments: [],
  missingInformation: [],
  ...overrides,
});

beforeEach(resetDatabase);
afterEach(() => setAiClientForTests(null));
afterAll(() => prisma.$disconnect());

describe('AI review (advisory)', () => {
  it('answers 503 when no AI is configured, and says so in /meta', async () => {
    setAiClientForTests(null);
    const reference = await createRequest();
    const res = await api().post(`/api/return-requests/${reference}/ai-review`).expect(503);
    expect(res.body.error.code).toBe('AI_NOT_CONFIGURED');
    const meta = await api().get('/api/meta').expect(200);
    expect(meta.body.data.aiEnabled).toBe(false);
  });

  it('stores the review, keeps it consistent with rule 2, and never changes the request', async () => {
    const calls = fakeAi(review({ photoAssessments: [{ photoId: 999, showsClaimedProblem: 'yes', description: 'x', manipulationRisk: 'low', manipulationSignals: [] }] }));
    const reference = await createInStatus('IN_REVIEW');
    const res = await api().post(`/api/return-requests/${reference}/ai-review`).set('X-Actor-Name', 'Asha').expect(201);

    expect(res.body.data).toMatchObject({
      recommendation: 'APPROVE',
      suggestedResolution: 'REPLACEMENT',
      suggestedRefundAmount: null, // only refunds carry an amount
      photoAssessments: [], // the model cannot invent photos
      model: 'fake/model',
      requestedBy: 'Asha',
    });
    expect(JSON.stringify(calls[0]!.user)).toContain(reference);

    const detail = await api().get(`/api/return-requests/${reference}`).expect(200);
    expect(detail.body.data.status).toBe('IN_REVIEW');
    expect(detail.body.data.latestAiReview.id).toBe(res.body.data.id);
  });

  it('drops photo claims when the model could not see the photos', async () => {
    const reference = await createInStatus('IN_REVIEW');
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    );
    const token = (await api().get(`/api/return-requests/${reference}`)).body.data.trackingToken;
    await api().post(`/api/track/${token}/photos`).attach('photo', png, 'a.png').expect(201);
    const photoId = (await api().get(`/api/return-requests/${reference}`)).body.data.photos[0].id;
    setAiClientForTests({
      model: 'fake/text-only',
      async completeJson({ schema }) {
        const value = schema.parse(
          review({ photoAssessments: [{ photoId, showsClaimedProblem: 'yes', description: 'x', manipulationRisk: 'low', manipulationSignals: [] }] }),
        );
        return { value, sawImages: false };
      },
    });
    const res = await api().post(`/api/return-requests/${reference}/ai-review`).expect(201);
    expect(res.body.data).toMatchObject({ photosAnalysed: false, photoAssessments: [] });
  });

  it('refuses to review a request that is already decided', async () => {
    fakeAi(review());
    const reference = await createInStatus('APPROVED');
    await api().post(`/api/return-requests/${reference}/ai-review`).expect(409);
  });
});

describe('AI helper (plan, then confirm)', () => {
  it('searches without proposing anything', async () => {
    fakeAi(plan({ intent: 'search', searchText: 'priya' }));
    await createRequest();
    const res = await api().post('/api/assistant/plan').send({ message: 'find priya' }).expect(200);
    expect(res.body.data.reply).toBe('Found 1 request.');
    expect(res.body.data.results).toHaveLength(1);
    expect(res.body.data.proposal).toBeUndefined();
  });

  it('explains a blocked action instead of proposing it (precheck)', async () => {
    const reference = await createRequest();
    fakeAi(plan({ intent: 'approve', reference, resolution: 'REFUND', refundAmount: '100', decisionReason: REASON }));
    const res = await api().post('/api/assistant/plan').send({ message: `approve ${reference}` }).expect(200);
    expect(res.body.data.proposal).toBeUndefined();
    expect(res.body.data.reply).toMatch(/Cannot move .* from Open to Approved/);
  });

  it('asks which request when none is stated or open', async () => {
    fakeAi(plan({ intent: 'complete', reference: 'it' }));
    const res = await api().post('/api/assistant/plan').send({ message: 'complete it' }).expect(200);
    expect(res.body.data.reply).toBe('Which request do you mean? Give me its reference, for example RD-000042.');
  });

  it('asks for what is missing rather than guessing', async () => {
    const reference = await createInStatus('IN_REVIEW');
    fakeAi(plan({ intent: 'approve', reference, resolution: 'REFUND' }));
    const res = await api().post('/api/assistant/plan').send({ message: 'approve it as a refund', currentReference: reference }).expect(200);
    expect(res.body.data.proposal).toBeUndefined();
    expect(res.body.data.reply).toMatch(/amount greater than 0/);
  });

  it('proposes, then executes on confirm, recorded as the AI assistant', async () => {
    const reference = await createInStatus('IN_REVIEW');
    // "it" is not a reference, so the request the agent has open is used; "₹1,499" is cleaned to 1499.
    fakeAi(plan({ intent: 'approve', reference: 'it', resolution: 'REFUND', refundAmount: '₹1,499', decisionReason: REASON }));
    const planned = await api()
      .post('/api/assistant/plan')
      .send({ message: 'approve it with a 1499 refund', currentReference: reference })
      .expect(200);
    const { proposal } = planned.body.data;
    expect(proposal.summary).toContain('from In Review to Approved with refund of ₹1499.00');

    const done = await api()
      .post('/api/assistant/execute')
      .set('X-Actor-Name', 'Asha')
      .send({ action: proposal.action, reference: proposal.reference, payload: proposal.payload })
      .expect(200);
    expect(done.body.data.reply).toBe(`Done: ${reference} is now Approved.`);

    const detail = await api().get(`/api/return-requests/${reference}`).expect(200);
    expect(detail.body.data.history.at(-1).actor).toEqual({ kind: 'AI', name: 'Assistant for Asha' });
  });

  it('re-checks every rule on execute, so a tampered proposal is refused', async () => {
    const reference = await createRequest();
    const res = await api()
      .post('/api/assistant/execute')
      .send({ action: 'transition', reference, payload: { to: 'COMPLETED' } })
      .expect(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
  });

  it('adds a note after confirmation and answers unknown requests with help', async () => {
    const reference = await createRequest();
    fakeAi(plan({ intent: 'add_note', reference, note: 'Courier picked it up.' }), plan({ intent: 'unknown' }));
    const planned = await api().post('/api/assistant/plan').send({ message: `note on ${reference}: courier picked it up` }).expect(200);
    await api().post('/api/assistant/execute').send(planned.body.data.proposal).expect(422); // summary is not part of a proposal
    const { action, payload } = planned.body.data.proposal;
    await api().post('/api/assistant/execute').send({ action, reference, payload }).expect(200);

    const help = await api().post('/api/assistant/plan').send({ message: 'what is the weather?' }).expect(200);
    expect(help.body.data.reply).toMatch(/^I can find requests/);
  });
});
