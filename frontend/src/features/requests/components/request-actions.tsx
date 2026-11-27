'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/feedback';
import { type ApiError, toApiError } from '@/lib/api-client';
import { removeRequest, transitionRequest } from '../api/requests-api';
import type { RequestStatus, ReturnRequestDetail } from '../types';
import { DecisionDialog, type DecisionDraft } from './decision-dialog';

const TRANSITION_LABELS: Record<RequestStatus, string> = {
  OPEN: 'Reopen',
  IN_REVIEW: 'Start review',
  APPROVED: 'Approve…',
  REJECTED: 'Reject…',
  COMPLETED: 'Mark completed',
};

interface Props {
  request: ReturnRequestDetail;
  onUpdated: (updated: ReturnRequestDetail) => void;
  onEdit: () => void;
  /** Opens a decision dialog prefilled with a draft (e.g. from the AI review). */
  pendingDecision?: { decision: 'APPROVED' | 'REJECTED'; draft: DecisionDraft; key: number } | null;
}

/**
 * Renders only the buttons the server says are legal right now (allowedActions).
 * The server still checks every rule; if it refuses, its reason is shown here.
 */
export function RequestActions({ request, onUpdated, onEdit, pendingDecision }: Props) {
  const router = useRouter();
  const { transitions, canEdit, canRemove } = request.allowedActions;
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ decision: 'APPROVED' | 'REJECTED'; draft?: DecisionDraft; key: number } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [lastPending, setLastPending] = useState(pendingDecision);

  // A new suggestion arrived from outside: open the matching dialog, prefilled.
  if (pendingDecision !== lastPending) {
    setLastPending(pendingDecision);
    if (pendingDecision) setDeciding(pendingDecision);
  }

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(null);
    }
  }

  const move = (to: RequestStatus) => run(to, async () => onUpdated(await transitionRequest(request.reference, { to })));

  const remove = () =>
    run('remove', async () => {
      await removeRequest(request.reference);
      router.push('/requests');
    });

  if (!transitions.length && !canEdit && !canRemove) {
    return <p className="text-sm text-slate-500">This request is closed. Notes can still be added.</p>;
  }

  return (
    <div className="space-y-3">
      {error && <Alert title="The server refused this action">{error.message}</Alert>}

      <div className="flex flex-wrap gap-2">
        {transitions.map((to) => (
          <Button
            key={to}
            variant={to === 'REJECTED' ? 'danger' : 'primary'}
            busy={busy === to}
            disabled={busy !== null}
            onClick={() =>
              to === 'APPROVED' || to === 'REJECTED' ? setDeciding({ decision: to, key: Date.now() }) : void move(to)
            }
          >
            {TRANSITION_LABELS[to]}
          </Button>
        ))}
        {canEdit && (
          <Button variant="secondary" onClick={onEdit} disabled={busy !== null}>
            Edit details
          </Button>
        )}
        {canRemove && (
          <Button variant="ghost" onClick={() => setConfirmRemove(true)} disabled={busy !== null} className="text-rose-700">
            Remove from desk
          </Button>
        )}
      </div>

      {deciding && (
        <DecisionDialog
          key={deciding.key}
          decision={deciding.decision}
          draft={deciding.draft}
          request={request}
          open
          onClose={() => setDeciding(null)}
          onDone={(updated) => {
            setDeciding(null);
            onUpdated(updated);
          }}
        />
      )}

      <Dialog open={confirmRemove} onClose={() => setConfirmRemove(false)} title={`Remove ${request.reference}?`}>
        <p className="text-sm text-slate-600">
          It disappears from the desk but stays on record. This cannot be undone from the app.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setConfirmRemove(false)}>
            Cancel
          </Button>
          <Button variant="danger" busy={busy === 'remove'} onClick={() => void remove()}>
            Remove
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
