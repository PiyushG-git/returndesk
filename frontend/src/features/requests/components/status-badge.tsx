'use client';

import { useMeta } from '@/features/meta/meta-context';
import { cn } from '@/lib/format';
import type { RequestStatus } from '../types';

// Colour plus a shape and the text label, so status is readable at a glance and without colour.
const STYLES: Record<RequestStatus, { badge: string; dot: string }> = {
  OPEN: { badge: 'bg-sky-50 text-sky-800 ring-sky-200', dot: 'bg-sky-500' },
  IN_REVIEW: { badge: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  APPROVED: { badge: 'bg-emerald-50 text-emerald-800 ring-emerald-200', dot: 'bg-emerald-500' },
  REJECTED: { badge: 'bg-rose-50 text-rose-800 ring-rose-200', dot: 'bg-rose-500' },
  COMPLETED: { badge: 'bg-slate-100 text-slate-700 ring-slate-300', dot: 'bg-slate-500' },
};

export function StatusBadge({ status, className }: { status: RequestStatus; className?: string }) {
  const { label } = useMeta();
  const style = STYLES[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
        style.badge,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden />
      {label(status)}
    </span>
  );
}
