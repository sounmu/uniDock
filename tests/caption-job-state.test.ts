import { expect, it } from "vitest";
import { isTerminal } from "../src/captions/job-state";

it("marks only end states terminal", () => {
  expect(isTerminal("succeeded")).toBe(true);
  expect(isTerminal("failed")).toBe(true);
  expect(isTerminal("cancelled")).toBe(true);
  expect(isTerminal("running")).toBe(false);
  expect(isTerminal("idle")).toBe(false);
});
