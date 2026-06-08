import { useCallback, useEffect, useState } from 'react';
import {
  api,
  ApiError,
  type TestListRecord,
  type TestMode,
  type TestSummary,
} from '../lib/api';

interface Options {
  limit?: number;
  mode?: TestMode;
  /** Skip the fetch entirely (e.g. user not signed in yet). */
  enabled?: boolean;
}

interface Result {
  tests: TestListRecord[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

interface SummaryOptions {
  mode?: TestMode;
  enabled?: boolean;
}

interface SummaryResult {
  summary: TestSummary;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

interface OverviewOptions {
  recentLimit?: number;
  enabled?: boolean;
}

interface OverviewResult {
  summary: TestSummary;
  recent: TestListRecord[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export const EMPTY_TEST_SUMMARY: TestSummary = {
  bestWpm: 0,
  avgWpm: 0,
  bestAcc: 0,
  bestWpmAcc: 0,
  totalTests: 0,
  totalSec: 0,
};

/**
 * Fetches the current user's history. Returns an empty array for guests
 * (401) so callers can just render the empty state instead of branching.
 */
export function useMyTests({ limit = 50, mode, enabled = true }: Options = {}): Result {
  const [tests, setTests] = useState<TestListRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.myTests({ limit, mode });
      setTests(res.tests);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setTests([]); // guest - empty list is the right answer
      } else {
        setError(err instanceof ApiError ? err.message : 'Could not load tests.');
      }
    } finally {
      setLoading(false);
    }
  }, [limit, mode, enabled]);

  useEffect(() => { refresh(); }, [refresh]);

  return { tests, loading, error, refresh };
}

export function useTestSummary({ mode, enabled = true }: SummaryOptions = {}): SummaryResult {
  const [summary, setSummary] = useState<TestSummary>(EMPTY_TEST_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.myTestSummary({ mode });
      setSummary(res.summary);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSummary(EMPTY_TEST_SUMMARY);
      } else {
        setError(err instanceof ApiError ? err.message : 'Could not load stats.');
      }
    } finally {
      setLoading(false);
    }
  }, [mode, enabled]);

  useEffect(() => { refresh(); }, [refresh]);

  return { summary, loading, error, refresh };
}

export function useTestOverview({ recentLimit = 5, enabled = true }: OverviewOptions = {}): OverviewResult {
  const [summary, setSummary] = useState<TestSummary>(EMPTY_TEST_SUMMARY);
  const [recent, setRecent] = useState<TestListRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.myTestOverview({ recentLimit });
      setSummary(res.summary);
      setRecent(res.recent);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSummary(EMPTY_TEST_SUMMARY);
        setRecent([]);
      } else {
        setError(err instanceof ApiError ? err.message : 'Could not load overview.');
      }
    } finally {
      setLoading(false);
    }
  }, [recentLimit, enabled]);

  useEffect(() => { refresh(); }, [refresh]);

  return { summary, recent, loading, error, refresh };
}
