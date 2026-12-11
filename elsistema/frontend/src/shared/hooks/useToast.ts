import { useCallback, useEffect, useRef, useState } from 'react';

export function useToast(durationMs = 2600) {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string) => {
      setToastMessage(message);
      if (timerRef.current !== null) {
        globalThis.clearTimeout(timerRef.current);
      }
      timerRef.current = globalThis.setTimeout(() => {
        setToastMessage(null);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        globalThis.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { toastMessage, showToast };
}
