import { AppError } from '../errors/app-error.js';
import {
  type RequestStatus,
  type Resolution,
  RESOLUTION_LABELS,
  STATUS_LABELS,
} from './return-request.js';

/**
 * The business rules, as pure functions: no database, no HTTP.
 * Services call these while holding a row lock, so every decision is made
 * on the request's current committed state. The same functions build
 * `allowedActions`, so the UI never re-implements a rule.
 */

// Rule 1: the only legal moves. Rejected and Completed are final.
const TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  OPEN: ['IN_REVIEW'],
  IN_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: ['COMPLETED'],
  REJECTED: [],
  COMPLETED: [],
};

// Rule 3: requests that block a new one for the same order + item.
// Mirrored by the partial unique index in the first migration.
export const LIVE_STATUSES: readonly RequestStatus[] = ['OPEN', 'IN_REVIEW', 'APPROVED'];

export function allowedTransitions(status: RequestStatus): readonly RequestStatus[] {
  return TRANSITIONS[status];
}

// Rule 4: details can be corrected only until the request is decided.
export function canEdit(status: RequestStatus): boolean {
  return status === 'OPEN' || status === 'IN_REVIEW';
}

// Rule 5: only Open or Rejected requests can be taken off the desk.
export function canRemove(status: RequestStatus): boolean {
  return status === 'OPEN' || status === 'REJECTED';
}

// Photos are evidence for the decision, so they can be added until the request is decided.
export function canAddPhotos(status: RequestStatus): boolean {
  return canEdit(status);
}

export const MAX_PHOTOS_PER_REQUEST = 6;

export interface AllowedActions {
  transitions: RequestStatus[];
  canEdit: boolean;
  canRemove: boolean;
  canAddNote: boolean;
  canAddPhotos: boolean;
}

export function allowedActions(status: RequestStatus): AllowedActions {
  return {
    transitions: [...TRANSITIONS[status]],
    canEdit: canEdit(status),
    canRemove: canRemove(status),
    canAddNote: true, // notes are allowed at every point in a request's life
    canAddPhotos: canAddPhotos(status),
  };
}

export function assertCanAddPhotos(reference: string, status: RequestStatus, photoCount: number): void {
  if (!canAddPhotos(status)) {
    throw new AppError(
      'REQUEST_LOCKED',
      `${reference} is ${STATUS_LABELS[status]}; photos can only be added before the request is decided.`,
      { status },
    );
  }
  if (photoCount >= MAX_PHOTOS_PER_REQUEST) {
    throw new AppError(
      'PHOTO_LIMIT_REACHED',
      `${reference} already has ${MAX_PHOTOS_PER_REQUEST} photos, the most a request can hold.`,
      { limit: MAX_PHOTOS_PER_REQUEST },
    );
  }
}

export interface TransitionCommand {
  to: RequestStatus;
  resolution?: Resolution | undefined;
  /** Decimal string with up to 2 places, already shape-checked by the controller. */
  refundAmount?: string | undefined;
}

/** What a legal transition writes besides the new status. */
export interface TransitionOutcome {
  status: RequestStatus;
  /** Only set when approving; undefined means "leave as is". */
  resolution?: Resolution;
  refundAmount?: string | null;
}

/** Rules 1 and 2. Throws a precise AppError for anything illegal. */
export function decideTransition(
  reference: string,
  from: RequestStatus,
  command: TransitionCommand,
): TransitionOutcome {
  const allowed = TRANSITIONS[from];
  if (!allowed.includes(command.to)) {
    const next = allowed.length
      ? `It can move to: ${allowed.map((s) => STATUS_LABELS[s]).join(', ')}.`
      : `${STATUS_LABELS[from]} is final.`;
    throw new AppError(
      'INVALID_TRANSITION',
      `Cannot move ${reference} from ${STATUS_LABELS[from]} to ${STATUS_LABELS[command.to]}. ${next}`,
      { from, to: command.to, allowed },
    );
  }

  if (command.to !== 'APPROVED') {
    if (command.resolution !== undefined || command.refundAmount !== undefined) {
      throw invalidFields({
        resolution: 'A resolution and refund amount are only set when approving.',
      });
    }
    return { status: command.to };
  }

  // Rule 2: approval needs a resolution, and only a refund carries an amount.
  if (command.resolution === undefined) {
    throw invalidFields({
      resolution: `Choose a resolution to approve: ${Object.values(RESOLUTION_LABELS).join(', ')}.`,
    });
  }
  if (command.resolution === 'REFUND') {
    if (command.refundAmount === undefined || Number(command.refundAmount) <= 0) {
      throw invalidFields({ refundAmount: 'A refund needs an amount greater than 0.' });
    }
    return { status: 'APPROVED', resolution: 'REFUND', refundAmount: command.refundAmount };
  }
  if (command.refundAmount !== undefined) {
    throw invalidFields({
      refundAmount: `Only a refund can have an amount, not ${RESOLUTION_LABELS[command.resolution]}.`,
    });
  }
  return { status: 'APPROVED', resolution: command.resolution, refundAmount: null };
}

/** Rule 4. */
export function assertEditable(reference: string, status: RequestStatus): void {
  if (!canEdit(status)) {
    throw new AppError(
      'REQUEST_LOCKED',
      `${reference} is ${STATUS_LABELS[status]}, so its details can no longer be changed. Notes can still be added.`,
      { status },
    );
  }
}

/** Rule 5. */
export function assertRemovable(reference: string, status: RequestStatus): void {
  if (!canRemove(status)) {
    throw new AppError(
      'NOT_REMOVABLE',
      `Only Open or Rejected requests can be removed; ${reference} is ${STATUS_LABELS[status]}.`,
      { status },
    );
  }
}

function invalidFields(fields: Record<string, string>): AppError {
  return new AppError('VALIDATION_FAILED', 'The approval details are not valid.', { fields });
}
