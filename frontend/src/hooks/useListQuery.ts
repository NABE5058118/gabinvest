import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

type ListDefaults = {
  status?: string;
  sort?: string;
};

export type ListParamPatch = Record<string, string | number | null | undefined>;

/**
 * Keeps list state (page, search, status, sort) in the URL so that
 * refreshing or navigating back preserves the current view.
 */
export function useListQuery(defaults: ListDefaults = {}) {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const q = searchParams.get('q') || '';
  const status = searchParams.get('status') || defaults.status || '';
  const sort = searchParams.get('sort') || defaults.sort || '';

  const setParams = useCallback(
    (patch: ListParamPatch) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === undefined || value === '') {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  return { page, q, status, sort, setParams };
}

export default useListQuery;
