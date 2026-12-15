import { describe, expect, it } from "vitest";
import { chronoAt } from "./chrono.ts";
import { PREP_SECONDS } from "./player.ts";

const T0 = 1_000_000;

describe("chronoAt", () => {
  it("préparation d'abord, en secondes entières arrondies au-dessus", () => {
    expect(chronoAt({ startedAt: T0, hold: 20, now: T0 })).toEqual({
      phase: "prep",
      remaining: PREP_SECONDS,
    });
    expect(chronoAt({ startedAt: T0, hold: 20, now: T0 + 1500 })).toEqual({
      phase: "prep",
      remaining: PREP_SECONDS - 1,
    });
  });
  it("puis le tenu, compté à rebours", () => {
    const hold0 = T0 + PREP_SECONDS * 1000;
    expect(chronoAt({ startedAt: T0, hold: 20, now: hold0 })).toEqual({
      phase: "hold",
      remaining: 20,
    });
    expect(chronoAt({ startedAt: T0, hold: 20, now: hold0 + 19_100 })).toEqual({
      phase: "hold",
      remaining: 1,
    });
  });
  it("fini au bout du tenu : `null`", () => {
    const end = T0 + (PREP_SECONDS + 20) * 1000;
    expect(chronoAt({ startedAt: T0, hold: 20, now: end })).toBeNull();
    expect(chronoAt({ startedAt: T0, hold: 20, now: end + 5000 })).toBeNull();
  });
});
