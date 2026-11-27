import {
  REASON_LABELS,
  REQUEST_STATUSES,
  RESOLUTION_LABELS,
  STATUS_LABELS,
} from '../domain/return-request.js';
import { allowedTransitions } from '../domain/return-request.policy.js';
import { aiEnabled } from '../ai/ai-client.js';
import { SORT_FIELDS } from '../validators/return-request.schemas.js';

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/** Enum values and labels, so the frontend never hard-codes them. */
export function meta() {
  return {
    statuses: REQUEST_STATUSES.map((value) => ({
      value,
      label: STATUS_LABELS[value],
      next: allowedTransitions(value),
    })),
    reasons: options(REASON_LABELS),
    resolutions: options(RESOLUTION_LABELS),
    sortFields: [...SORT_FIELDS],
    // Lets the UI hide AI buttons when the server has no AI configured.
    aiEnabled: aiEnabled(),
  };
}
