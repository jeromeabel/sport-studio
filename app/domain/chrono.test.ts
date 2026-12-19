import { describe, expect, it } from "vitest";
import { chronoAt, formatElapsed } from "./chrono.ts";
import { PREP_SECONDS } from "./player.ts";

const T0 = 1_000_000;
const GO = T0 + PREP_SECONDS * 1000;

describe("chronoAt", () => {
  it("préparation d'abord, en secondes entières arrondies au-dessus", () => {
    expect(chronoAt({ startedAt: T0, now: T0 })).toEqual({
      phase: "prep",
      remaining: PREP_SECONDS,
    });
    expect(chronoAt({ startedAt: T0, now: T0 + 1500 })).toEqual({
      phase: "prep",
      remaining: PREP_SECONDS - 1,
    });
  });
  it("puis le temps tenu, qui monte sans fin, en secondes entières finies", () => {
    expect(chronoAt({ startedAt: T0, now: GO })).toEqual({ phase: "run", elapsed: 0 });
    expect(chronoAt({ startedAt: T0, now: GO + 37_900 })).toEqual({ phase: "run", elapsed: 37 });
  });
});

describe("formatElapsed", () => {
  it.each([
    [0, "0:00"],
    [37, "0:37"],
    [65, "1:05"],
  ])("%i s → %s", (s, text) => expect(formatElapsed(s)).toBe(text));
});
