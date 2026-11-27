import { apiFetch } from '@/lib/api-client';
import type {
  ListFilters,
  ListMeta,
  RequestDetailsInput,
  ReturnRequestDetail,
  ReturnRequestSummary,
  TransitionInput,
} from '../types';

const BASE = '/api/return-requests';

/** Search, filters, sort and paging are all sent to the server; nothing is filtered in the browser. */
export function listRequests(filters: ListFilters, signal?: AbortSignal) {
  return apiFetch<{ data: ReturnRequestSummary[]; meta: ListMeta }>(BASE, {
    signal,
    query: {
      q: filters.q,
      status: filters.status.join(','),
      reason: filters.reason,
      sort: filters.sort,
      order: filters.order,
      page: filters.page,
      pageSize: filters.pageSize,
    },
  });
}

export async function getRequest(reference: string, signal?: AbortSignal) {
  const { data } = await apiFetch<{ data: ReturnRequestDetail }>(`${BASE}/${reference}`, { signal });
  return data;
}

export async function createRequest(input: RequestDetailsInput) {
  const { data } = await apiFetch<{ data: ReturnRequestDetail }>(BASE, { method: 'POST', body: input });
  return data;
}

export async function updateRequest(reference: string, patch: Partial<RequestDetailsInput>) {
  const { data } = await apiFetch<{ data: ReturnRequestDetail }>(`${BASE}/${reference}`, {
    method: 'PATCH',
    body: patch,
  });
  return data;
}

export async function transitionRequest(reference: string, input: TransitionInput) {
  const { data } = await apiFetch<{ data: ReturnRequestDetail }>(`${BASE}/${reference}/transitions`, {
    method: 'POST',
    body: input,
  });
  return data;
}

export function removeRequest(reference: string) {
  return apiFetch<void>(`${BASE}/${reference}`, { method: 'DELETE' });
}
