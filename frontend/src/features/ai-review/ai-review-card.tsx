'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { useMeta } from '@/features/meta/meta-context';
import type { AiReview, DecisionDraft } from '@/features/requests';
import { apiFetch, type ApiError, toApiError } from '@/lib/api-client';
import { cn, formatDateTime, formatMoney } from '@/lib/format';

const RECOMMENDATION = {
  APPROVE: { label: 'Approve', style: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  REJECT: { label: 'Reject', style: 'bg-rose-50 text-rose-800 ring-rose-200' },
  NEED_MORE_INFO: { label: 'Needs more information', style: 'bg-amber-50 text-amber-800 ring-amber-200' },
} as const;

const RISK = {
  low: 'text-emerald-700',
  medium: 'text-amber-700',
  high: 'text-rose-700',
} as const;

interface Props {
  reference: string;
  review: AiReview | null;
  /** True while the request is undecided. */
  canRequest: boolean;
  /** Decisions the request can take right now (from allowedActions). */
  canDecide: { approve: boolean; reject: boolean };
  onReviewed: () => void;
  onUse: (decision: 'APPROVED' | 'REJECTED', draft: DecisionDraft) => void;
}

/**
 * An advisory second opinion. The agent reads it, can open the decision
 * dialog prefilled with it, and still makes (and can change) the decision.
 */
export function AiReviewCard({ reference, review, canRequest, canDecide, onReviewed, onUse }: Props) {
  const { aiEnabled, label } = useMeta();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  if (!aiEnabled) {
    return <p className="text-sm text-slate-500">AI suggestions are not configured on this server.</p>;
  }

  async function ask() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/return-requests/${reference}/ai-review`, { method: 'POST' });
      onReviewed();
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  const decision = review?.recommendation === 'APPROVE' ? 'APPROVED' : review?.recommendation === 'REJECT' ? 'REJECTED' : null;
  const usable = decision === 'APPROVED' ? canDecide.approve : decision === 'REJECTED' ? canDecide.reject : false;

  return (
    <div className="space-y-4">
      {error && <Alert>{error.message}</Alert>}

      {review ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', RECOMMENDATION[review.recommendation].style)}>
              Suggests: {RECOMMENDATION[review.recommendation].label}
            </span>
            <span className="text-xs text-slate-500">{review.confidence} confidence</span>
          </div>
          <p className="text-sm text-slate-800">{review.summary}</p>

          {review.suggestedResolution && (
            <p className="text-sm text-slate-700">
              Suggested resolution: <strong>{label(review.suggestedResolution)}</strong>
              {review.suggestedRefundAmount && ` · ${formatMoney(review.suggestedRefundAmount)}`}
            </p>
          )}

          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Draft message for the customer</p>
            <p className="mt-1 text-sm text-slate-800">{review.customerMessage}</p>
          </div>

          {review.photoAssessments.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Photo checks</p>
              <ul className="space-y-2">
                {review.photoAssessments.map((photo) => (
                  <li key={photo.photoId} className="text-sm">
                    <p className="text-slate-800">
                      Photo #{photo.photoId}: {photo.description}{' '}
                      <span className="text-slate-500">(shows the claimed problem: {photo.showsClaimedProblem})</span>
                    </p>
                    <p className={cn('text-xs', RISK[photo.manipulationRisk])}>
                      Edited or AI-generated risk: {photo.manipulationRisk}
                      {photo.manipulationSignals.length > 0 && `: ${photo.manipulationSignals.join('; ')}`}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {review.photosAnalysed === false && (
            <p className="text-xs text-amber-700">
              The AI model could not look at the photos, so this suggestion is based on the text and camera data only.
            </p>
          )}

          {review.missingInformation.length > 0 && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Ask the customer for</p>
              <ul className="mt-1 list-disc pl-5 text-sm text-slate-800">
                {review.missingInformation.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-slate-500">
            Advisory only: you make the decision. Photo checks are signals, not proof. {review.model} ·{' '}
            {formatDateTime(review.createdAt)}
            {review.requestedBy && ` · asked by ${review.requestedBy}`}
          </p>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          Ask the AI to read the request, notes and photos and suggest a decision with a message for the customer.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {review && decision && (
          <Button
            disabled={!usable}
            title={usable ? undefined : 'Start the review first'}
            onClick={() =>
              onUse(decision, {
                resolution: review.suggestedResolution,
                refundAmount: review.suggestedRefundAmount,
                decisionReason: review.customerMessage,
              })
            }
          >
            Use this suggestion…
          </Button>
        )}
        {canRequest && (
          <Button variant="secondary" busy={busy} onClick={ask}>
            {busy ? 'Analysing…' : review ? 'Ask again' : 'Ask AI for a suggestion'}
          </Button>
        )}
      </div>
      {review && decision && !usable && canRequest && (
        <p className="text-xs text-slate-500">Start the review to use this suggestion.</p>
      )}
    </div>
  );
}
