import { useEffect, useState } from "react";

type Result<T> = { key: string; data?: T; error?: string };

/** Loads data from the database whenever the key changes. */
export function useData<T>(key: string, load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T>>({ key });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => isCurrent && setResult({ key, data }),
      (error) => isCurrent && setResult({ key, error: String(error) }),
    );
    return () => {
      isCurrent = false;
    };
  }, [key, version]);

  // Never show the result of a previous key, e.g. the runs of another week
  const { data, error } = result.key === key ? result : {};
  return { data, error, reload: () => setVersion((v) => v + 1) };
}
