import { apiFetch } from '@/lib/api-client';

export interface Tracking {
  reference: string;
  status: 'OPEN' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  reason: string;
  orderNumber: string;
  itemName: string;
  quantity: number;
  createdAt: string;
  decision: { resolution: string | null; refundAmount: string | null; reason: string | null } | null;
  progress: Array<{ status: string; at: string }>;
  photos: Array<{ id: number; url: string; createdAt: string }>;
  feedback: { rating: number; comment: string | null; createdAt: string } | null;
  canAddPhotos: boolean;
  canGiveFeedback: boolean;
}

export async function getTracking(token: string, signal?: AbortSignal) {
  const { data } = await apiFetch<{ data: Tracking }>(`/api/track/${token}`, { signal });
  return data;
}

export async function giveFeedback(token: string, input: { rating: number; comment: string }) {
  const { data } = await apiFetch<{ data: NonNullable<Tracking['feedback']> }>(`/api/track/${token}/feedback`, {
    method: 'POST',
    body: input,
  });
  return data;
}
