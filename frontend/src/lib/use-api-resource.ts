'use client';

import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { type ApiError, toApiError } from './api-client';

interface ResourceState<T> {
  /** Which request produced this state; a different key means "still loading". */
  key: string | null;
  data: T | undefined;
  error: ApiError | undefined;
}

/**
 * Loads data for `key` and re-loads whenever the key changes. A newer request
 * aborts the older one, so a slow response can never overwrite a newer one.
 * The previous data stays visible while the next page loads (no blank flash).
 */
export function useApiResource<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [reloads, setReloads] = useState(0);
  const [state, setState] = useState<ResourceState<T>>({ key: null, data: undefined, error: undefined });
  const requestKey = `${key}#${reloads}`;

  const run = useEffectEvent((signal: AbortSignal) => load(signal));

  useEffect(() => {
    const controller = new AbortController();
    run(controller.signal).then(
      (data) => setState({ key: requestKey, data, error: undefined }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ key: requestKey, data: previous.data, error: toApiError(error) }));
      },
    );
    return () => controller.abort();
  }, [requestKey]);

  const reload = useCallback(() => setReloads((count) => count + 1), []);
  /** Replace the data after a successful mutation, without another round trip. */
  const replace = useCallback(
    (data: T) => setState({ key: requestKey, data, error: undefined }),
    [requestKey],
  );

  const isLoading = state.key !== requestKey;
  return {
    data: state.data,
    error: isLoading ? undefined : state.error,
    isLoading,
    reload,
    replace,
  };
}
