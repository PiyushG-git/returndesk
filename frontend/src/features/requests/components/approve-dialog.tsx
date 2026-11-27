'use client';

import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/feedback';
import { Field, Input } from '@/components/ui/field';
import { useMeta } from '@/features/meta/meta-context';
import { type ApiError, toApiError } from '@/lib/api-client';
import { transitionRequest } from '../api/requests-api';
import type { Resolution, ReturnRequestDetail } from '../types';

interface Props {
  request: ReturnRequestDetail;
  open: boolean;
  onClose: () => void;
  onApproved: (updated: ReturnRequestDetail) => void;
}

/** Approval needs a resolution; the amount field appears only for a refund (rule 2, checked by the server). */
export function ApproveDialog({ request, open, onClose, onApproved }: Props) {
  const { resolutions } = useMeta();
  const [resolution, setResolution] = useState<Resolution | ''>('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await transitionRequest(request.reference, {
        to: 'APPROVED',
        ...(resolution ? { resolution } : {}),
        ...(resolution === 'REFUND' && amount ? { refundAmount: amount.trim() } : {}),
      });
      onApproved(updated);
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Approve ${request.reference}`}>
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Alert>{Object.values(error.fields)[0] ?? error.message}</Alert>}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">Resolution</legend>
          {resolutions.map((option) => (
            <label key={option.value} className="flex min-h-10 items-center gap-3 rounded-lg px-3 ring-1 ring-slate-200 has-checked:bg-indigo-50 has-checked:ring-indigo-300">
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
        </fieldset>

        {resolution === 'REFUND' && (
          <Field id="refundAmount" label="Refund amount (₹)" error={error?.fields.refundAmount}>
            <Input
              id="refundAmount"
              inputMode="decimal"
              placeholder="e.g. 1499.00"
              value={amount}
              error={error?.fields.refundAmount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" busy={busy}>Approve</Button>
        </div>
      </form>
    </Dialog>
  );
}
