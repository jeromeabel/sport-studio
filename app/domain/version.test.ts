import { describe, expect, it } from "vitest";
import { buildStamp } from "./version.ts";

describe("buildStamp", () => {
  it("date et heure de Paris", () => {
    expect(buildStamp(new Date("2026-11-29T23:10:00Z"))).toBe("30/11/26 - 00:10");
    expect(buildStamp(new Date("2026-07-01T10:05:00Z"))).toBe("01/07/26 - 12:05");
  });

  it("minuit pile donne 00 et jamais 24", () => {
    expect(buildStamp(new Date("2026-11-29T23:00:00Z"))).toBe("30/11/26 - 00:00");
  });
});
