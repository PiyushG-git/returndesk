'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { ListFilters, RequestStatus, ReturnReason } from '../types';

export const DEFAULT_FILTERS: ListFilters = {
  q: '',
  status: [],
  reason: '',
  sort: 'createdAt',
  order: 'desc',
  page: 1,
  pageSize: 20,
};

const SORTS: ListFilters['sort'][] = ['createdAt', 'updatedAt', 'reference', 'customerName', 'status'];

/**
 * The list's search, filters, sort and page live in the URL, so a refresh,
 * the back button or a shared link shows exactly the same view.
 */
export function useListFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo<ListFilters>(() => {
    const page = Number(searchParams.get('page'));
    const sort = searchParams.get('sort') as ListFilters['sort'];
    return {
      q: searchParams.get('q') ?? '',
      status: (searchParams.get('status') ?? '').split(',').filter(Boolean) as RequestStatus[],
      reason: (searchParams.get('reason') ?? '') as ReturnReason | '',
      sort: SORTS.includes(sort) ? sort : DEFAULT_FILTERS.sort,
      order: searchParams.get('order') === 'asc' ? 'asc' : 'desc',
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: DEFAULT_FILTERS.pageSize,
    };
  }, [searchParams]);

  /** Any change other than the page itself starts again from page 1. */
  const update = useCallback(
    (changes: Partial<ListFilters>) => {
      const next = { ...filters, ...changes, page: changes.page ?? 1 };
      const params = new URLSearchParams();
      if (next.q) params.set('q', next.q);
      if (next.status.length) params.set('status', next.status.join(','));
      if (next.reason) params.set('reason', next.reason);
      if (next.sort !== DEFAULT_FILTERS.sort) params.set('sort', next.sort);
      if (next.order !== DEFAULT_FILTERS.order) params.set('order', next.order);
      if (next.page > 1) params.set('page', String(next.page));
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [filters, pathname, router],
  );

  const isFiltered = Boolean(filters.q || filters.status.length || filters.reason);
  const reset = useCallback(() => router.replace(pathname, { scroll: false }), [pathname, router]);

  return { filters, update, reset, isFiltered };
}
