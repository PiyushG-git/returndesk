import type { RequestAiReview, RequestNote, RequestPhoto, ReturnRequest } from '../generated/prisma/client.js';
import { allowedActions } from '../domain/return-request.policy.js';
import type { ReturnRequestDetail } from '../models/return-request.model.js';

/**
 * JSON presenters: database rows in, API shapes out. Field names match the
 * request bodies the API accepts, and money is a decimal string ("1499.00").
 */

export function summary(request: ReturnRequest) {
  return {
    reference: request.reference,
    status: request.status,
    reason: request.reason,
    customerName: request.customerName,
    customerEmail: request.customerEmail,
    customerPhone: request.customerPhone,
    orderNumber: request.orderNumber,
    itemSku: request.itemSku,
    itemName: request.itemName,
    quantity: request.quantity,
    resolution: request.resolution,
    refundAmount: request.refundAmount?.toFixed(2) ?? null,
    decisionReason: request.decisionReason,
    createdAt: request.createdAt.toISOString(),
    updatedAt: request.updatedAt.toISOString(),
  };
}

export function note(entry: RequestNote) {
  return {
    id: entry.id,
    body: entry.body,
    author: entry.author,
    createdAt: entry.createdAt.toISOString(),
  };
}

export function photo(entry: RequestPhoto, reference: string) {
  return {
    id: entry.id,
    url: `/api/return-requests/${reference}/photos/${entry.id}/content`,
    contentType: entry.contentType,
    sizeBytes: entry.sizeBytes,
    originalName: entry.originalName,
    source: entry.source,
    uploadedBy: entry.uploadedBy,
    camera: entry.metadata,
    createdAt: entry.createdAt.toISOString(),
  };
}

/** An AI review is advisory: the agent decides. */
export function aiReview(review: RequestAiReview) {
  return {
    id: review.id,
    model: review.model,
    requestedBy: review.requestedBy,
    createdAt: review.createdAt.toISOString(),
    ...(review.result as Record<string, unknown>),
  };
}

export function detail(request: ReturnRequestDetail) {
  return {
    ...summary(request),
    // What the UI may offer right now, computed by the same rules the API enforces.
    allowedActions: allowedActions(request.status),
    notes: request.notes.map(note),
    photos: request.photos.map((entry) => photo(entry, request.reference)),
    latestAiReview: request.aiReviews[0] ? aiReview(request.aiReviews[0]) : null,
    // The agent shares /track/<trackingToken> with the customer.
    trackingToken: request.trackingToken,
    feedback: request.feedback && {
      rating: request.feedback.rating,
      comment: request.feedback.comment,
      createdAt: request.feedback.createdAt.toISOString(),
    },
    history: request.events.map((event) => ({
      id: event.id,
      type: event.type,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      changes: event.changes,
      actor: { kind: event.actorKind, name: event.actorName },
      createdAt: event.createdAt.toISOString(),
    })),
  };
}
