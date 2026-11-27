/**
 * Fills a clean database with realistic, rule-abiding data.
 *
 * Everything goes through the same service functions the API uses, so each
 * seeded request obeys the five rules and carries a true, back-dated history.
 * Re-runnable: it empties the tables first. Run with `npm run db:seed`.
 *
 * Result: 40 requests, 38 visible on the desk (every status x every reason is
 * covered), 2 removed (hidden but kept), notes on half of them, a few
 * corrections, and a rule-3 "re-raise" after an earlier request was completed.
 */
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

// Imported after .env is loaded, because config/env.ts validates on import.
const { prisma } = await import('../src/config/prisma.js');
const service = await import('../src/services/return-request.service.js');
const tracking = await import('../src/services/tracking.service.js');
const { REQUEST_STATUSES, RETURN_REASONS } = await import('../src/domain/return-request.js');

type Status = (typeof REQUEST_STATUSES)[number];
type Reason = (typeof RETURN_REASONS)[number];
type ActionContext = import('../src/services/return-request.service.js').ActionContext;

const CUSTOMERS = [
  ['Priya Sharma', 'priya.sharma@example.com', '+91 98200 11111'],
  ['Rahul Verma', 'rahul.verma@example.com', '+91 98200 22222'],
  ['Ananya Iyer', 'ananya.iyer@example.com', null],
  ['Vikram Singh', 'vikram.singh@example.com', '+91 98200 44444'],
  ['Neha Gupta', 'neha.gupta@example.com', '+91 98200 55555'],
  ['Arjun Mehta', 'arjun.mehta@example.com', null],
  ['Kavya Reddy', 'kavya.reddy@example.com', '+91 98200 77777'],
  ['Rohan Das', 'rohan.das@example.com', '+91 98200 88888'],
  ['Sneha Kulkarni', 'sneha.kulkarni@example.com', '+91 98200 99999'],
  ['Aditya Rao', 'aditya.rao@example.com', null],
  ['Meera Pillai', 'meera.pillai@example.com', '+91 98201 12345'],
  ['Karan Malhotra', 'karan.malhotra@example.com', '+91 98201 54321'],
] as const;

const PRODUCTS = [
  ['CHAIR-ERGO-01', 'Ergonomic Office Chair', 8999],
  ['CUSHION-MF-02', 'Memory Foam Seat Cushion', 1499],
  ['PILLOW-CV-03', 'Cervical Contour Pillow', 1299],
  ['DESK-STD-04', 'Height-Adjustable Standing Desk', 18999],
  ['INSOLE-AR-05', 'Arch Support Insoles', 899],
  ['BELT-BK-06', 'Back Support Belt', 1199],
  ['FOOTREST-07', 'Ergonomic Footrest', 1799],
  ['STAND-LP-08', 'Aluminium Laptop Stand', 1599],
] as const;

const AGENTS = ['Asha', 'Rahul K', 'Meera'] as const;

// Customer-facing explanations, as an agent would write them.
const APPROVAL_REASONS = {
  REFUND: 'We checked your photos and order details and approved a full refund to your original payment method.',
  REPLACEMENT: 'The issue is confirmed, so we will send you a replacement as soon as the pickup is done.',
  STORE_CREDIT: 'Your return is approved. As discussed, the amount is added to your account as store credit.',
} as const;

const REJECTION_REASONS = [
  'The return window of 7 days had already closed when the request was raised.',
  'The photos show signs of use, so the item cannot be accepted under our return policy.',
  'The item received at our warehouse does not match the order, so we cannot process this return.',
];

const FEEDBACK: Array<[number, string | null]> = [
  [5, 'Quick and polite. Thank you!'],
  [4, 'Took a couple of days but the explanation was clear.'],
  [2, 'I did not agree with the decision, but at least I know why.'],
  [3, null],
];

const NOTES: Record<Reason, string[]> = {
  DAMAGED: [
    'Customer shared photos: the base is cracked on arrival.',
    'Courier confirmed the parcel was dented in transit.',
    'Pickup scheduled for tomorrow between 10am and 1pm.',
  ],
  WRONG_ITEM: [
    'Customer received the wrong size variant.',
    'Warehouse confirms a picking error on this order.',
    'Correct item reserved for dispatch.',
  ],
  SIZE_ISSUE: [
    'Customer says the fit is too tight; asked for the next size.',
    'Sizing chart shared with the customer.',
    'Customer prefers store credit over an exchange.',
  ],
  NOT_AS_DESCRIBED: [
    'Colour differs from the product photos.',
    'Asked the catalogue team to review the listing.',
    'Customer agreed to a return after a call.',
  ],
  CHANGED_MIND: [
    'Within the 7-day return window.',
    'Item unused, original packaging intact.',
    'Reminded the customer that return shipping is free.',
  ],
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const seedNow = Date.now();
const at = (time: number): ActionContext['now'] => new Date(time);
const ctx = (agent: string, time: number): ActionContext => ({
  actor: { kind: 'HUMAN', name: agent },
  now: at(time),
});

let orderSequence = 10240;

interface Plan {
  status: Status;
  reason: Reason;
  index: number;
  orderNumber?: string;
  itemIndex?: number;
  daysAgo: number;
  withNotes: boolean;
  correction: boolean;
}

/** Creates one request and walks it, through legal moves only, to its target status. */
async function seedRequest(plan: Plan): Promise<string> {
  const [customerName, customerEmail, customerPhone] = CUSTOMERS[plan.index % CUSTOMERS.length]!;
  const [itemSku, itemName, price] = PRODUCTS[plan.itemIndex ?? (plan.index * 3) % PRODUCTS.length]!;
  const quantity = plan.index % 7 === 0 ? 2 : 1;
  const agent = AGENTS[plan.index % AGENTS.length]!;
  let time = seedNow - plan.daysAgo * DAY + (plan.index % 9) * HOUR;

  const created = await service.create(
    {
      customerName,
      customerEmail,
      customerPhone,
      orderNumber: plan.orderNumber ?? `ORD-${(orderSequence += 7)}`,
      itemSku,
      itemName,
      quantity,
      reason: plan.reason,
    },
    ctx(agent, time),
  );
  const reference = created.reference;
  const notes = NOTES[plan.reason];

  if (plan.correction) {
    time += 2 * HOUR;
    await service.correctDetails(reference, { customerPhone: '+91 90000 00000', quantity: quantity + 1 }, ctx(agent, time));
  }
  if (plan.withNotes) {
    time += 3 * HOUR;
    await service.addNote(reference, notes[0]!, ctx(agent, time));
  }
  if (plan.status === 'OPEN') return reference;

  time += 5 * HOUR;
  await service.transition(reference, { to: 'IN_REVIEW' }, ctx(agent, time));
  if (plan.withNotes) {
    time += 6 * HOUR;
    await service.addNote(reference, notes[1]!, ctx(agent, time));
  }
  if (plan.status === 'IN_REVIEW') return reference;

  time += DAY;
  if (plan.status === 'REJECTED') {
    const decisionReason = REJECTION_REASONS[plan.index % REJECTION_REASONS.length]!;
    await service.transition(reference, { to: 'REJECTED', decisionReason }, ctx(agent, time));
    await maybeFeedback(plan.index, created.trackingToken);
    return reference;
  }

  const resolution = (['REFUND', 'REPLACEMENT', 'STORE_CREDIT'] as const)[plan.index % 3]!;
  const decisionReason = APPROVAL_REASONS[resolution];
  await service.transition(
    reference,
    resolution === 'REFUND'
      ? { to: 'APPROVED', resolution, refundAmount: (price * quantity).toFixed(2), decisionReason }
      : { to: 'APPROVED', resolution, decisionReason },
    ctx(agent, time),
  );
  await maybeFeedback(plan.index, created.trackingToken);
  if (plan.withNotes) {
    time += 4 * HOUR;
    await service.addNote(reference, notes[2]!, ctx(agent, time));
  }
  if (plan.status === 'APPROVED') return reference;

  time += 2 * DAY;
  await service.transition(reference, { to: 'COMPLETED' }, ctx(agent, time));
  return reference;
}

/** Every other decided request gets a customer rating, given through its tracking link. */
async function maybeFeedback(index: number, token: string) {
  if (index % 2 !== 1) return;
  const [rating, comment] = FEEDBACK[index % FEEDBACK.length]!;
  await tracking.giveFeedback(token, { rating, comment });
}

async function main() {
  console.log('Emptying tables…');
  await prisma.$executeRawUnsafe(
    'TRUNCATE request_feedback, request_photos, request_notes, request_events, return_requests RESTART IDENTITY CASCADE',
  );

  // 36 requests: the first 25 cover every status x reason combination.
  for (let index = 0; index < 36; index++) {
    await seedRequest({
      index,
      status: REQUEST_STATUSES[index % REQUEST_STATUSES.length]!,
      reason: RETURN_REASONS[Math.floor(index / REQUEST_STATUSES.length) % RETURN_REASONS.length]!,
      daysAgo: 45 - index,
      withNotes: index % 2 === 0,
      correction: index % 9 === 4,
    });
  }

  // Rule 3 in action: a completed return, then a new request for the same order + item.
  await seedRequest({ index: 36, status: 'COMPLETED', reason: 'DAMAGED', orderNumber: 'ORD-20001', itemIndex: 0, daysAgo: 20, withNotes: true, correction: false });
  await seedRequest({ index: 37, status: 'OPEN', reason: 'DAMAGED', orderNumber: 'ORD-20001', itemIndex: 0, daysAgo: 6, withNotes: true, correction: false });

  // Two removed requests: hidden from the desk, kept in the database.
  const removedOpen = await seedRequest({ index: 38, status: 'OPEN', reason: 'CHANGED_MIND', daysAgo: 9, withNotes: false, correction: false });
  await service.remove(removedOpen, ctx('Asha', seedNow - 8 * DAY));
  const removedRejected = await seedRequest({ index: 39, status: 'REJECTED', reason: 'WRONG_ITEM', daysAgo: 12, withNotes: false, correction: false });
  await service.remove(removedRejected, ctx('Meera', seedNow - 7 * DAY));

  const visible = await prisma.returnRequest.groupBy({
    by: ['status'],
    where: { deletedAt: null },
    _count: true,
    orderBy: { status: 'asc' },
  });
  const [total, removed, notes, events] = await Promise.all([
    prisma.returnRequest.count(),
    prisma.returnRequest.count({ where: { deletedAt: { not: null } } }),
    prisma.requestNote.count(),
    prisma.requestEvent.count(),
  ]);
  const feedback = await prisma.requestFeedback.count();
  console.log(`Seeded ${total} requests (${total - removed} on the desk, ${removed} removed), ${notes} notes, ${events} history events, ${feedback} customer ratings.`);
  console.log('On the desk by status:', Object.fromEntries(visible.map((row) => [row.status, row._count])));
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
