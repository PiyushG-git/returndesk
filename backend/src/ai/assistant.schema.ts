import { z } from 'zod';
import { REQUEST_STATUSES, RESOLUTIONS } from '../domain/return-request.js';

/**
 * What the model turns an agent's message into. It only extracts; it never
 * decides. Anything the message does not state stays null.
 */
export const AssistantPlanSchema = z.strictObject({
  intent: z.enum(['search', 'show', 'start_review', 'approve', 'reject', 'complete', 'add_note', 'unknown']),
  reference: z.string().nullable().describe('A reference like RD-000042, or null. "it"/"this one" means the current request.'),
  searchText: z.string().nullable().describe('For search: a customer name, email, order number or reference fragment.'),
  statuses: z.array(z.enum(REQUEST_STATUSES)).nullable().describe('For search: statuses mentioned, else null.'),
  resolution: z.enum(RESOLUTIONS).nullable(),
  refundAmount: z.string().nullable().describe('Decimal string such as "1499" or "1499.50", only if stated.'),
  decisionReason: z.string().nullable().describe('The message for the customer, copied from the agent (see the rules).'),
  note: z.string().nullable().describe('For add_note: the note text exactly as the agent wants it.'),
});

export type AssistantPlan = z.infer<typeof AssistantPlanSchema>;
