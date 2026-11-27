'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { useMeta } from '@/features/meta/meta-context';
import { type ApiError, toApiError } from '@/lib/api-client';
import { transitionRequest } from '../api/requests-api';
import type { Resolution, ReturnRequestDetail } from '../types';

/** Values the dialog can start with, e.g. an AI suggestion the agent can accept or change. */
export interface DecisionDraft {
  resolution?: Resolution | null;
  refundAmount?: string | null;
  decisionReason?: string | null;
}

interface Props {
  decision: 'APPROVED' | 'REJECTED';
  request: ReturnRequestDetail;
  draft?: DecisionDraft;
  open: boolean;
  onClose: () => void;
  onDone: (updated: ReturnRequestDetail) => void;
}

/**
 * Approve or reject. Both need a reason the customer will read; approving also
 * needs a resolution, and an amount only for refunds. The server checks all of
 * it (rules 1 and 2) and its field messages are shown here.
 */
export function DecisionDialog({ decision, request, draft, open, onClose, onDone }: Props) {
  const { resolutions } = useMeta();
  const approving = decision === 'APPROVED';
  const [resolution, setResolution] = useState<Resolution | ''>(draft?.resolution ?? '');
  const [amount, setAmount] = useState(draft?.refundAmount ?? '');
  const [reason, setReason] = useState(draft?.decisionReason ?? '');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = error?.fields ?? {};

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await transitionRequest(request.reference, {
        to: decision,
        ...(approving && resolution ? { resolution } : {}),
        ...(approving && resolution === 'REFUND' && amount.trim() ? { refundAmount: amount.trim() } : {}),
        decisionReason: reason,
      });
      onDone(updated);
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`${approving ? 'Approve' : 'Reject'} ${request.reference}`}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && !Object.keys(fields).length && <Alert>{error.message}</Alert>}
        {!approving && (
          <p className="text-sm text-slate-600">Rejected is final: the request cannot move again. Notes can still be added.</p>
        )}

        {approving && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">Resolution</legend>
            {resolutions.map((option) => (
              <label
                key={option.value}
                className="flex min-h-10 items-center gap-3 rounded-lg px-3 ring-1 ring-slate-200 has-checked:bg-indigo-50 has-checked:ring-indigo-300"
              >
                <input
                  type="radio"
                  name="resolution"
                  value={option.value}
                  checked={resolution === option.value}
                  onChange={() => setResolution(option.value as Resolution)}
                  className="size-4 accent-indigo-600"
                />
                <span className="text-sm text-slate-800">{option.label}</span>
              </label>
            ))}
            {fields.resolution && <p className="text-sm text-rose-600">{fields.resolution}</p>}
          </fieldset>
        )}

        {approving && resolution === 'REFUND' && (
          <Field id="refundAmount" label="Refund amount (₹)" error={fields.refundAmount}>
            <Input
              id="refundAmount"
              inputMode="decimal"
              placeholder="e.g. 1499.00"
              value={amount}
              error={fields.refundAmount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        )}

        <Field
          id="decisionReason"
          label="Reason for the customer"
          error={fields.decisionReason}
          hint="The customer sees this on their tracking page."
        >
          <Textarea
            id="decisionReason"
            rows={3}
            maxLength={1000}
            value={reason}
            error={fields.decisionReason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant={approving ? 'primary' : 'danger'} busy={busy}>
            {approving ? 'Approve' : 'Reject'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
