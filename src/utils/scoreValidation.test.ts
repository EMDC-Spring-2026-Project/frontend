import { describe, expect, it } from "vitest";
import { validateScore } from "./scoreValidation";

describe("validateScore", () => {
  it.each([
    ["4", 4],
    ["4.5", 4.5],
    ["0", 0],
    [" 5 ", 5],
  ])("accepts %j", (typed, value) => {
    expect(validateScore(typed, 0, 5)).toEqual({ value, error: null });
  });

  it("treats an empty box as unanswered, not as zero", () => {
    expect(validateScore("", 0, 5)).toEqual({ value: undefined, error: null });
  });

  it.each([
    ["6", "Highest score is 5"],
    ["-1", "Lowest score is 0"],
    ["abc", "Enter a number"],
  ])("rejects %j", (typed, error) => {
    expect(validateScore(typed, 0, 5)).toEqual({ value: undefined, error });
  });
});
