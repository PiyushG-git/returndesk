'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { Stars } from './feedback-form';

interface Props {
  trackingToken: string;
  feedback: { rating: number; comment: string | null; createdAt: string } | null;
}

/** On the agent's page: the link to send the customer, and their feedback once given. */
export function CustomerLinkCard({ trackingToken, feedback }: Props) {
  const [copied, setCopied] = useState(false);
  const path = `/track/${trackingToken}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm text-slate-600">
          Send this private link to the customer. They can follow progress, see the decision and its reason, add photos
          before the decision, and rate the outcome afterwards.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <a href={path} target="_blank" rel="noreferrer" className="truncate font-mono text-sm text-indigo-700 hover:underline">
            {path}
          </a>
          <Button variant="secondary" onClick={copy} className="shrink-0">
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-3">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Customer feedback</p>
        {feedback ? (
          <div className="mt-1 space-y-1 text-sm">
            <Stars rating={feedback.rating} />
            {feedback.comment && <p className="text-slate-800">“{feedback.comment}”</p>}
            <p className="text-xs text-slate-500">{formatDateTime(feedback.createdAt)}</p>
          </div>
        ) : (
          <p className="mt-1 text-sm text-slate-500">No feedback yet.</p>
        )}
      </div>
    </div>
  );
}
