import { prisma } from '../config/prisma.js';
import { canGiveFeedback } from '../domain/return-request.policy.js';
import { AppError } from '../errors/app-error.js';
import { isUniqueViolation } from '../models/db-errors.js';
import { addPhoto, type UploadedFile } from './photo.service.js';
import { lockOrNotFound } from './return-request.service.js';

/**
 * The customer's side of a request, reached only through the secret tracking
 * link. It exposes what the customer needs (status, decision, reason) and
 * nothing internal (agent notes, agent names, contact details).
 */

const CUSTOMER = { kind: 'HUMAN' as const, name: 'Customer' };

function trackingNotFound(): AppError {
  return new AppError('TRACKING_NOT_FOUND', 'This tracking link is not valid, or the request was withdrawn.');
}

export async function getTracking(token: string) {
  const request = await prisma.returnRequest.findFirst({
    where: { trackingToken: token, deletedAt: null },
    include: {
      events: { where: { type: { in: ['CREATED', 'STATUS_CHANGED'] } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      photos: { where: { source: 'CUSTOMER' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      feedback: true,
    },
  });
  if (!request) throw trackingNotFound();
  return request;
}

export type TrackingDetail = Awaited<ReturnType<typeof getTracking>>;

async function referenceFor(token: string): Promise<string> {
  const request = await prisma.returnRequest.findFirst({
    where: { trackingToken: token, deletedAt: null },
    select: { reference: true },
  });
  if (!request) throw trackingNotFound();
  return request.reference;
}

/** Customers can add photos of the item, under the same rules as agents (until decided, max 6). */
export async function addCustomerPhoto(token: string, file: UploadedFile) {
  const reference = await referenceFor(token);
  return addPhoto(reference, file, { actor: CUSTOMER, source: 'CUSTOMER' });
}

export async function giveFeedback(token: string, input: { rating: number; comment: string | null }) {
  const reference = await referenceFor(token);
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await lockOrNotFound(tx, reference);
      if (!canGiveFeedback(locked.status)) {
        throw new AppError('FEEDBACK_NOT_ALLOWED', 'Feedback can be given once the request has been approved or rejected.', {
          status: locked.status,
        });
      }
      const existing = await tx.requestFeedback.findUnique({ where: { requestId: locked.id } });
      if (existing) throw alreadyGiven();
      return tx.requestFeedback.create({ data: { requestId: locked.id, ...input } });
    });
  } catch (error) {
    // Two submissions at once: the unique index on request_id lets only one in.
    if (isUniqueViolation(error)) throw alreadyGiven();
    throw error;
  }
}

function alreadyGiven(): AppError {
  return new AppError('FEEDBACK_ALREADY_GIVEN', 'Thank you, feedback for this request has already been received.');
}
