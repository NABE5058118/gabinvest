import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Search field state with debounced updates to a URL search param.
 *
 * Keeps typing responsive while the URL (and therefore the request) updates
 * only after the user pauses. External URL changes (back/forward) are synced
 * back into the input.
 */
export function useDebouncedSearchParam(
  paramValue: string,
  setParam: (value: string) => void,
  delay = 300
) {
  const [value, setValue] = useState(paramValue);
  const timerRef = useRef<number | null>(null);
  const paramRef = useRef(paramValue);
  const setParamRef = useRef(setParam);

  useEffect(() => {
    setParamRef.current = setParam;
  }, [setParam]);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Sync external param changes into the input (browser back/forward).
  useEffect(() => {
    if (paramValue === paramRef.current) return;
    cancelPending();
    paramRef.current = paramValue;
    setValue(paramValue);
  }, [paramValue, cancelPending]);

  useEffect(() => cancelPending, [cancelPending]);

  const onChange = useCallback(
    (next: string) => {
      setValue(next);
      cancelPending();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        paramRef.current = next;
        setParamRef.current(next);
      }, delay);
    },
    [cancelPending, delay]
  );

  const resetInput = useCallback(() => {
    cancelPending();
    setValue('');
  }, [cancelPending]);

  const clear = useCallback(() => {
    resetInput();
    paramRef.current = '';
    setParamRef.current('');
  }, [resetInput]);

  return { value, onChange, clear, resetInput };
}

export default useDebouncedSearchParam;
