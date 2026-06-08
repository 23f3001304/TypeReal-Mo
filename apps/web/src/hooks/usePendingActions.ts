import { useCallback, useRef, useState } from 'react';

export function usePendingActions() {
  const pendingRef = useRef<Set<string>>(new Set());
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());

  const isPending = useCallback((key: string) => pending.has(key), [pending]);

  const runPending = useCallback(async (key: string, action: () => Promise<void>) => {
    if (pendingRef.current.has(key)) return false;

    pendingRef.current.add(key);
    setPending(new Set(pendingRef.current));
    try {
      await action();
      return true;
    } finally {
      pendingRef.current.delete(key);
      setPending(new Set(pendingRef.current));
    }
  }, []);

  return { isPending, runPending };
}
