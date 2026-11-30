import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { fingerprint } from "./useScoreDraft";

export type ServerSnapshot<T> = { id: unknown; values: T } | null;

const same = (a: unknown, b: unknown) => fingerprint(a) === fingerprint(b);

/**
 * Puts a sheet from the server into the form. A different sheet replaces the
 * form. A newer copy of the same sheet (for example the reply to a Save) only
 * updates the boxes the judge hasn't changed since the last copy, so a score
 * typed while a Save was still sending isn't wiped out.
 */
export function syncFromServer<T extends Record<string | number, unknown>>(
  lastRef: MutableRefObject<ServerSnapshot<T>>,
  id: unknown,
  next: T,
  setValues: Dispatch<SetStateAction<T>>
) {
  const last = lastRef.current;
  lastRef.current = { id, values: next };
  if (!last || last.id !== id) {
    setValues(next);
    return;
  }
  setValues((current) => {
    const merged = { ...current };
    const keys = new Set([...Object.keys(next), ...Object.keys(last.values)]);
    keys.forEach((key) => {
      const k = key as keyof T;
      if (same(current[k], last.values[k])) merged[k] = next[k];
    });
    return merged;
  });
}
