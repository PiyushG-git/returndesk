'use client';

import { useMeta } from '@/features/meta/meta-context';
import { formatDateTime, humanise } from '@/lib/format';
import type { HistoryEntry } from '../types';

/** Who did what, in order. Comes from the append-only request_events table. */
export function RequestHistory({ history }: { history: HistoryEntry[] }) {
  const { label } = useMeta();

  const describe = (entry: HistoryEntry) => {
    switch (entry.type) {
      case 'CREATED':
        return 'Raised the request';
      case 'STATUS_CHANGED':
        return `Moved from ${label(entry.fromStatus)} to ${label(entry.toStatus)}`;
      case 'DETAILS_CORRECTED':
        return `Corrected ${Object.keys(entry.changes ?? {}).map(humanise).join(', ').toLowerCase()}`;
      case 'REMOVED':
        return 'Removed from the desk';
    }
  };

  return (
    <ol className="space-y-3">
      {history.map((entry) => (
        <li key={entry.id} className="flex gap-3 text-sm">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-slate-400" aria-hidden />
          <div>
            <p className="text-slate-800">{describe(entry)}</p>
            <p className="text-xs text-slate-500">
              {entry.actor.name ?? 'Unnamed agent'}
              {entry.actor.kind === 'AI' && ' (AI assistant)'} · {formatDateTime(entry.createdAt)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
