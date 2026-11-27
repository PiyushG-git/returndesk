import { z } from 'zod';
import {
  FIELD_LIMITS,
  REQUEST_STATUSES,
  RESOLUTIONS,
  RETURN_REASONS,
  normaliseItemKey,
} from '../domain/return-request.js';

/**
 * Shapes of everything the API accepts. Objects are strict: an unknown field
 * (for example `status` or `reference` in a create or edit) is refused, so
 * clients cannot bypass the lifecycle or invent a reference.
 */

const requiredText = (max: number) =>
  z
    .string({ error: 'Required.' })
    .trim()
    .min(1, 'Required.')
    .max(max, `At most ${max} characters.`);

const itemKey = (max: number) => requiredText(max).transform(normaliseItemKey);

const detailFields = {
  customerName: requiredText(FIELD_LIMITS.customerName),
  customerEmail: z
    .email({ error: 'Enter a valid email address.' })
    .max(FIELD_LIMITS.customerEmail)
    .transform((email) => email.toLowerCase()),
  customerPhone: z
    .string()
    .trim()
    .max(FIELD_LIMITS.customerPhone, `At most ${FIELD_LIMITS.customerPhone} characters.`)
    .regex(/^[+\d\s()-]*$/, 'Use digits, spaces, +, - or brackets.')
    .transform((phone) => (phone === '' ? null : phone))
    .nullable(),
  orderNumber: itemKey(FIELD_LIMITS.orderNumber),
  itemSku: itemKey(FIELD_LIMITS.itemSku),
  itemName: requiredText(FIELD_LIMITS.itemName),
  quantity: z
    .number({ error: 'Must be a whole number.' })
    .int('Must be a whole number.')
    .min(1, 'At least 1.')
    .max(FIELD_LIMITS.maxQuantity, `At most ${FIELD_LIMITS.maxQuantity}.`),
  reason: z.enum(RETURN_REASONS, { error: `One of: ${RETURN_REASONS.join(', ')}.` }),
};

export const CreateRequestSchema = z.strictObject({
  ...detailFields,
  customerPhone: detailFields.customerPhone.optional().transform((phone) => phone ?? null),
});
export type CreateRequestInput = z.infer<typeof CreateRequestSchema>;

export const UpdateRequestSchema = z
  .strictObject({
    customerName: detailFields.customerName.optional(),
    customerEmail: detailFields.customerEmail.optional(),
    customerPhone: detailFields.customerPhone.optional(),
    orderNumber: detailFields.orderNumber.optional(),
    itemSku: detailFields.itemSku.optional(),
    itemName: detailFields.itemName.optional(),
    quantity: detailFields.quantity.optional(),
    reason: detailFields.reason.optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    error: 'Send at least one field to change.',
  });
export type UpdateRequestInput = z.infer<typeof UpdateRequestSchema>;

// Money travels as a decimal string ("1499.00") so it never passes through a float.
const money = z
  .union([z.string(), z.number()], { error: 'Must be an amount such as 1499.50.' })
  .transform((value) => String(value).trim())
  .refine((value) => /^\d{1,8}(\.\d{1,2})?$/.test(value), 'Must be an amount with up to 2 decimals.');

export const TransitionSchema = z.strictObject({
  to: z.enum(REQUEST_STATUSES, { error: `One of: ${REQUEST_STATUSES.join(', ')}.` }),
  resolution: z.enum(RESOLUTIONS, { error: `One of: ${RESOLUTIONS.join(', ')}.` }).optional(),
  refundAmount: money.optional(),
  decisionReason: z.string().max(1000, 'At most 1000 characters.').optional(),
});
export type TransitionInput = z.infer<typeof TransitionSchema>;

export const FeedbackSchema = z.strictObject({
  rating: z
    .number({ error: 'Choose a rating from 1 to 5.' })
    .int('Choose a rating from 1 to 5.')
    .min(1, 'Choose a rating from 1 to 5.')
    .max(5, 'Choose a rating from 1 to 5.'),
  comment: z
    .string()
    .trim()
    .max(1000, 'At most 1000 characters.')
    .optional()
    .transform((comment) => (comment ? comment : null)),
});

/** Tracking tokens are 32 hex characters; anything else is a 404. */
export const TRACKING_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

export const AddNoteSchema = z.strictObject({
  body: requiredText(FIELD_LIMITS.noteBody),
});

export const SORT_FIELDS = ['createdAt', 'updatedAt', 'reference', 'customerName', 'status'] as const;
export type SortField = (typeof SORT_FIELDS)[number];

// Accepts ?status=OPEN,IN_REVIEW as well as ?status=OPEN&status=IN_REVIEW.
const csvList = <T extends readonly [string, ...string[]]>(values: T, name: string) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((raw) =>
      (Array.isArray(raw) ? raw : raw === undefined ? [] : [raw])
        .flatMap((part) => part.split(','))
        .map((part) => part.trim().toUpperCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(values, { error: `${name} must be one of: ${values.join(', ')}.` })));

const positiveInt = (fallback: number, max = Number.MAX_SAFE_INTEGER) =>
  z.preprocess(
    (raw) => (raw === undefined || raw === '' ? fallback : raw),
    z.coerce
      .number({ error: 'Must be a whole number.' })
      .int('Must be a whole number.')
      .min(1, 'Must be 1 or more.')
      .max(max, `At most ${max}.`),
  );

export const ListQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100, 'At most 100 characters.')
    .optional()
    .transform((q) => (q ? q : undefined)),
  status: csvList(REQUEST_STATUSES, 'status'),
  reason: csvList(RETURN_REASONS, 'reason'),
  sort: z.enum(SORT_FIELDS, { error: `sort must be one of: ${SORT_FIELDS.join(', ')}.` }).default('createdAt'),
  order: z.enum(['asc', 'desc'], { error: 'order must be asc or desc.' }).default('desc'),
  page: positiveInt(1),
  pageSize: positiveInt(20, 100),
});
export type ListQuery = z.infer<typeof ListQuerySchema>;

/** References look like RD-000042; anything else cannot exist, so it is a 404. */
export const REFERENCE_PATTERN = /^RD-\d{6,}$/;
