// Any number in the range is allowed, decimals included (Melissa, Nov 2026).

export type ScoreValidation = {
  /** The parsed score, or undefined when the box is empty or invalid. */
  value: number | undefined;
  /** A message to show the judge, or null when the entry is fine. */
  error: string | null;
};

export function validateScore(raw: string, low: number, high: number): ScoreValidation {
  const text = raw.trim();
  if (text === "") return { value: undefined, error: null };

  const value = Number(text);
  if (!Number.isFinite(value)) return { value: undefined, error: "Enter a number" };
  if (value < low) return { value: undefined, error: `Lowest score is ${low}` };
  if (value > high) return { value: undefined, error: `Highest score is ${high}` };
  return { value, error: null };
}
