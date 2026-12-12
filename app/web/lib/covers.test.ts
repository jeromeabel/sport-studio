import { describe, expect, it } from "vitest";
import { SEANCE_TYPES } from "../../domain/schema";
import { coverFamily, seanceCover } from "./covers";

describe("couvertures de séance", () => {
  it("chaque type de séance a sa famille et son image", () => {
    for (const t of SEANCE_TYPES) {
      expect(coverFamily({ type: t }), t).not.toBeNull();
      expect(seanceCover({ type: t }), t).toMatch(/\.webp$/);
    }
  });
  it("bureau → pause", () => {
    expect(coverFamily({ type: "bureau" })).toBe("pause");
    expect(seanceCover({ type: "bureau" })).toContain("pause.webp");
  });
  it("mobilité de chaque jour → mobilite-quotidienne ; sinon mobilite", () => {
    expect(coverFamily({ type: "mobilite", daily: true })).toBe("mobilite-quotidienne");
    expect(coverFamily({ type: "mobilite" })).toBe("mobilite");
    expect(coverFamily({ type: "mobilite", daily: false })).toBe("mobilite");
    // `daily` ne change que la mobilité.
    expect(coverFamily({ type: "renfo", daily: true })).toBe("renfo");
  });
  it("séance sans type : pas de couverture", () => {
    expect(coverFamily({})).toBeNull();
    expect(seanceCover({})).toBeNull();
    expect(seanceCover({ daily: true })).toBeNull();
  });
});
