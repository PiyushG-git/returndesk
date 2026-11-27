import { z } from 'zod';
import { RESOLUTIONS } from '../domain/return-request.js';

/**
 * The exact shape the model must answer in. Every field is required (null
 * when not applicable) so the JSON schema can be strict.
 */
export const AiReviewSchema = z.strictObject({
  recommendation: z.enum(['APPROVE', 'REJECT', 'NEED_MORE_INFO']),
  confidence: z.enum(['low', 'medium', 'high']),
  summary: z.string().describe('Two or three sentences for the agent: what the evidence shows and why.'),
  suggestedResolution: z.enum(RESOLUTIONS).nullable().describe('Only when recommending APPROVE.'),
  suggestedRefundAmount: z
    .string()
    .nullable()
    .describe('Decimal string with up to 2 places, only for a REFUND; otherwise null.'),
  customerMessage: z
    .string()
    .describe('A polite, specific explanation the customer will read (40-400 characters). No internal details.'),
  photoAssessments: z.array(
    z.strictObject({
      photoId: z.number().int(),
      showsClaimedProblem: z.enum(['yes', 'no', 'unclear']),
      description: z.string().describe('What is visible in the photo, in one sentence.'),
      manipulationRisk: z.enum(['low', 'medium', 'high']),
      manipulationSignals: z
        .array(z.string())
        .describe('Concrete visual reasons for the risk level, e.g. inconsistent lighting; empty if none.'),
    }),
  ),
  missingInformation: z.array(z.string()).describe('What the agent should ask the customer for, if anything.'),
});

export type AiReview = z.infer<typeof AiReviewSchema>;
