import { allowedActions, canGiveFeedback } from '../domain/return-request.policy.js';
import type { TrackingDetail } from '../services/tracking.service.js';

/**
 * What the customer sees on the tracking page. Deliberately leaves out agent
 * notes, agent names and contact details: only the request, its progress and
 * the decision with its reason.
 */
export function tracking(request: TrackingDetail, token: string) {
  const decided = canGiveFeedback(request.status);
  return {
    reference: request.reference,
    status: request.status,
    reason: request.reason,
    orderNumber: request.orderNumber,
    itemName: request.itemName,
    quantity: request.quantity,
    createdAt: request.createdAt.toISOString(),
    decision: decided
      ? {
          resolution: request.resolution,
          refundAmount: request.refundAmount?.toFixed(2) ?? null,
          reason: request.decisionReason,
        }
      : null,
    progress: request.events.map((event) => ({
      status: event.type === 'CREATED' ? 'OPEN' : event.toStatus,
      at: event.createdAt.toISOString(),
    })),
    photos: request.photos.map((photo) => ({
      id: photo.id,
      url: `/api/track/${token}/photos/${photo.id}/content`,
      createdAt: photo.createdAt.toISOString(),
    })),
    feedback: request.feedback && {
      rating: request.feedback.rating,
      comment: request.feedback.comment,
      createdAt: request.feedback.createdAt.toISOString(),
    },
    canAddPhotos: allowedActions(request.status).canAddPhotos,
    canGiveFeedback: decided && !request.feedback,
  };
}
