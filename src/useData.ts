import { useEffect, useState } from "react";

type Result<T> = { key: string; data?: T; error?: string };

// Last results of lists, so that going back shows them at once and at the old scroll position
const lastResults = new Map<string, unknown>();

/**
 * Loads data from the database whenever the key changes.
 * With "showLast" the previous result is shown until the new one is there. Never use it for forms, as
 * they would start with outdated values.
 */
export function useData<T>(key: string, load: () => Promise<T>, { showLast = false } = {}) {
  const [result, setResult] = useState<Result<T>>({ key });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => {
        if (showLast) lastResults.set(key, data);
        if (isCurrent) setResult({ key, data });
      },
      (error) => isCurrent && setResult({ key, error: String(error) }),
    );
    return () => {
      isCurrent = false;
    };
  }, [key, version]);

  // Never show the result of another key, e.g. the runs of another week
  const { data, error } = result.key === key ? result : {};
  return {
    data: data ?? (showLast && !error ? (lastResults.get(key) as T | undefined) : undefined),
    error,
    reload: () => setVersion((v) => v + 1),
  };
}
