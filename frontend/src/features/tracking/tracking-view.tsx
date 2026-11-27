'use client';

import type { ReactNode } from 'react';
import { useMeta } from '@/features/meta/meta-context';
import { cn, formatDateTime, formatMoney } from '@/lib/format';
import type { Tracking } from './api';

const MESSAGES: Record<Tracking['status'], string> = {
  OPEN: 'We have received your return request.',
  IN_REVIEW: 'Our team is reviewing your request.',
  APPROVED: 'Good news: your return has been approved.',
  REJECTED: 'We could not approve this return.',
  COMPLETED: 'Your return is complete.',
};

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
      {children}
    </section>
  );
}

/** The customer's view: where the request stands, the decision and why. */
export function TrackingView({ tracking, children }: { tracking: Tracking; children?: ReactNode }) {
  const { label } = useMeta();
  const rejected = tracking.status === 'REJECTED';

  return (
    <div className="space-y-4">
      <div>
        <p className="font-mono text-sm text-slate-500">{tracking.reference}</p>
        <h1 className="text-2xl font-bold tracking-tight">{MESSAGES[tracking.status]}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {tracking.itemName} × {tracking.quantity} · order {tracking.orderNumber} · {label(tracking.reason)}
        </p>
      </div>

      {tracking.decision && (
        <div
          className={cn(
            'space-y-2 rounded-xl border p-4 sm:p-5',
            rejected ? 'border-rose-200 bg-rose-50' : 'border-emerald-200 bg-emerald-50',
          )}
        >
          <p className={cn('font-semibold', rejected ? 'text-rose-800' : 'text-emerald-800')}>
            {rejected
              ? 'Return not approved'
              : `${label(tracking.decision.resolution)}${tracking.decision.refundAmount ? ` of ${formatMoney(tracking.decision.refundAmount)}` : ''}`}
          </p>
          {tracking.decision.reason && <p className="text-sm text-slate-800">{tracking.decision.reason}</p>}
        </div>
      )}

      <Card title="Progress">
        <ol className="space-y-3">
          {tracking.progress.map((step, index) => (
            <li key={`${step.status}-${index}`} className="flex gap-3 text-sm">
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-indigo-500" aria-hidden />
              <div>
                <p className="text-slate-800">{step.status === 'OPEN' ? 'Request received' : label(step.status)}</p>
                <p className="text-xs text-slate-500">{formatDateTime(step.at)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {children}
    </div>
  );
}

export { Card as TrackingCard };
