'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Alert } from '@/components/ui/feedback';
import { type ApiError, toApiError } from '@/lib/api-client';
import { removeRequest, transitionRequest } from '../api/requests-api';
import type { RequestStatus, ReturnRequestDetail } from '../types';
import { ApproveDialog } from './approve-dialog';

const TRANSITION_LABELS: Record<RequestStatus, string> = {
  OPEN: 'Reopen',
  IN_REVIEW: 'Start review',
  APPROVED: 'Approve…',
  REJECTED: 'Reject…',
  COMPLETED: 'Mark completed',
};

type Pending = { kind: 'reject' } | { kind: 'remove' } | null;

interface Props {
  request: ReturnRequestDetail;
  onUpdated: (updated: ReturnRequestDetail) => void;
  onEdit: () => void;
}

/**
 * Renders only the buttons the server says are legal right now (allowedActions).
 * The server still checks every rule; if it refuses, its reason is shown here.
 */
export function RequestActions({ request, onUpdated, onEdit }: Props) {
  const router = useRouter();
  const { transitions, canEdit, canRemove } = request.allowedActions;
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [pending, setPending] = useState<Pending>(null);

  async function run(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(null);
      setPending(null);
    }
  }

  const move = (to: RequestStatus) =>
    run(to, async () => onUpdated(await transitionRequest(request.reference, { to })));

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
            onClick={() => {
              if (to === 'APPROVED') setApproving(true);
              else if (to === 'REJECTED') setPending({ kind: 'reject' });
              else void move(to);
            }}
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
          <Button variant="ghost" onClick={() => setPending({ kind: 'remove' })} disabled={busy !== null} className="text-rose-700">
            Remove from desk
          </Button>
        )}
      </div>

      <ApproveDialog
        request={request}
        open={approving}
        onClose={() => setApproving(false)}
        onApproved={(updated) => {
          setApproving(false);
          onUpdated(updated);
        }}
      />

      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title={pending?.kind === 'remove' ? `Remove ${request.reference}?` : `Reject ${request.reference}?`}
      >
        <p className="text-sm text-slate-600">
          {pending?.kind === 'remove'
            ? 'It disappears from the desk but stays on record. This cannot be undone from the app.'
            : 'Rejected is final: the request cannot move again. Notes can still be added.'}
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button>
          <Button
            variant="danger"
            busy={busy !== null}
            onClick={() => (pending?.kind === 'remove' ? remove() : move('REJECTED'))}
          >
            {pending?.kind === 'remove' ? 'Remove' : 'Reject'}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
