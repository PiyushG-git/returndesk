'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Alert, EmptyState, Skeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';
import { listRequests } from '../api/requests-api';
import { useListFilters } from '../hooks/use-list-filters';
import { RequestFilters } from './request-filters';
import { RequestResults } from './request-results';

export function RequestList() {
  const { filters, update, reset, isFiltered } = useListFilters();
  const { data, error, isLoading, reload } = useApiResource(JSON.stringify(filters), (signal) =>
    listRequests(filters, signal),
  );

  const meta = data?.meta;
  const first = meta && meta.total > 0 ? (meta.page - 1) * meta.pageSize + 1 : 0;
  const last = meta ? Math.min(meta.page * meta.pageSize, meta.total) : 0;

  return (
    <div className="space-y-4">
      <RequestFilters filters={filters} onChange={update} onReset={reset} isFiltered={isFiltered} />

      <div className="flex min-h-6 items-center justify-between text-sm text-slate-600" aria-live="polite">
        <span>{meta && !error ? `Showing ${first}–${last} of ${meta.total}` : ''}</span>
        {isLoading && data && <span className="text-xs text-slate-500">Updating…</span>}
      </div>

      {error ? (
        <Alert title="Could not load return requests" action={<Button variant="secondary" onClick={reload}>Try again</Button>}>
          {error.message}
        </Alert>
      ) : !data ? (
        <ListSkeleton />
      ) : data.data.length === 0 ? (
        isFiltered ? (
          <EmptyState title="No requests match these filters" action={<Button variant="secondary" onClick={reset}>Clear filters</Button>}>
            Try a shorter search or fewer filters.
          </EmptyState>
        ) : (
          <EmptyState title="No return requests yet" action={<Link href="/requests/new" className="font-medium text-indigo-700 hover:underline">Raise the first one</Link>} />
        )
      ) : (
        <div className={cn('transition-opacity', isLoading && 'opacity-60')}>
          <RequestResults requests={data.data} />
        </div>
      )}

      {meta && meta.totalPages > 1 && !error && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-2">
          <Button variant="secondary" disabled={meta.page <= 1 || isLoading} onClick={() => update({ page: meta.page - 1 })}>
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {meta.page} of {meta.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={meta.page >= meta.totalPages || isLoading}
            onClick={() => update({ page: meta.page + 1 })}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading return requests" role="status">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} className="h-16 w-full" />
      ))}
    </div>
  );
}
