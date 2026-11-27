/**
 * The vocabulary of a return request: statuses, reasons, resolutions, their
 * human labels and field limits. Pure TypeScript, so it can be shared by the
 * API, the seed script and tests. Prisma's generated enums must match these
 * (checked at compile time in models/return-request.model.ts).
 */

export const REQUEST_STATUSES = ['OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const RETURN_REASONS = [
  'DAMAGED',
  'WRONG_ITEM',
  'SIZE_ISSUE',
  'NOT_AS_DESCRIBED',
  'CHANGED_MIND',
] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];

export const RESOLUTIONS = ['REFUND', 'REPLACEMENT', 'STORE_CREDIT'] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

export const STATUS_LABELS: Record<RequestStatus, string> = {
  OPEN: 'Open',
  IN_REVIEW: 'In Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  COMPLETED: 'Completed',
};

export const REASON_LABELS: Record<ReturnReason, string> = {
  DAMAGED: 'Damaged',
  WRONG_ITEM: 'Wrong Item',
  SIZE_ISSUE: 'Size Issue',
  NOT_AS_DESCRIBED: 'Not As Described',
  CHANGED_MIND: 'Changed Mind',
};

export const RESOLUTION_LABELS: Record<Resolution, string> = {
  REFUND: 'Refund',
  REPLACEMENT: 'Replacement',
  STORE_CREDIT: 'Store Credit',
};

/** Column sizes from the schema, so validation and the database agree. */
export const FIELD_LIMITS = {
  customerName: 120,
  customerEmail: 254,
  customerPhone: 32,
  orderNumber: 64,
  itemSku: 64,
  itemName: 200,
  noteBody: 2000,
  actorName: 80,
  maxQuantity: 1000,
} as const;

/**
 * Order numbers and SKUs are compared for rule 3, so "ord-1 " and "ORD-1"
 * must be the same value. The database refuses anything not in this form.
 */
export function normaliseItemKey(value: string): string {
  return value.trim().toUpperCase();
}

/** Who performed an action: a person in the UI, or an AI assistant acting for them. */
export interface Actor {
  kind: 'HUMAN' | 'AI';
  name: string | null;
}
