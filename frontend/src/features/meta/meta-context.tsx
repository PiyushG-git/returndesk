'use client';

import { createContext, type ReactNode, useContext } from 'react';
import { apiFetch } from '@/lib/api-client';
import { humanise } from '@/lib/format';
import { useApiResource } from '@/lib/use-api-resource';

interface Option {
  value: string;
  label: string;
}

export interface Meta {
  statuses: Array<Option & { next: string[] }>;
  reasons: Option[];
  resolutions: Option[];
  /** False when the server has no AI configured: AI buttons are hidden. */
  aiEnabled: boolean;
}

interface MetaValue extends Meta {
  label: (code: string | null | undefined) => string;
}

const MetaContext = createContext<MetaValue | null>(null);

/**
 * Loads statuses, reasons and resolutions (with labels) from GET /api/meta
 * once, so labels and enum values live only in the backend. Until it loads,
 * or if it fails, labels fall back to a readable form of the code.
 */
export function MetaProvider({ children }: { children: ReactNode }) {
  const { data } = useApiResource('meta', (signal) => apiFetch<{ data: Meta }>('/api/meta', { signal }));
  const meta = data?.data ?? { statuses: [], reasons: [], resolutions: [], aiEnabled: false };

  const labels = new Map(
    [...meta.statuses, ...meta.reasons, ...meta.resolutions].map((option) => [option.value, option.label]),
  );
  const label = (code: string | null | undefined) => (code ? (labels.get(code) ?? humanise(code)) : '');

  return <MetaContext value={{ ...meta, label }}>{children}</MetaContext>;
}

export function useMeta(): MetaValue {
  const value = useContext(MetaContext);
  if (!value) throw new Error('useMeta must be used inside <MetaProvider>.');
  return value;
}
