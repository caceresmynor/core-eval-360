import { useCallback, useEffect, useRef, useState } from 'react';

import type { HealthResponse } from '../../shared/types';
import { fetchHealth } from '../api/health';

export type HealthState = { kind: 'loading' } | { kind: 'ready'; data: HealthResponse } | { kind: 'error' };

export function useHealth() {
  const [state, setState] = useState<HealthState>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  const runFetch = useCallback(async (signal: AbortSignal) => {
    try {
      const data = await fetchHealth(signal);
      if (!signal.aborted) setState({ kind: 'ready', data });
    } catch {
      if (!signal.aborted) setState({ kind: 'error' });
    } finally {
      if (!signal.aborted) setRefreshing(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRefreshing(true);
    await runFetch(controller.signal);
  }, [runFetch]);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    fetchHealth(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'error' });
      });
    return () => {
      controller.abort();
    };
  }, []);

  return { state, refreshing, refresh };
}
