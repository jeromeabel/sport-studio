import { describe, expect, test } from "vitest";
import { adjustFields, adjustPreview, applyValues, isNoChange } from "./adjust.ts";
import { painLine, sessionFacts } from "./session-end.ts";

describe("adjust", () => {
  test("un champ par valeur présente, borne basse, pas par type", () => {
    expect(adjustFields({ sets: 3, reps: [8, 12], rest: 60, side: true })).toEqual([
      { key: "sets", label: "Séries", step: 1, min: 1, value: 3 },
      { key: "reps", label: "Répétitions", step: 1, min: 1, value: 8 },
      { key: "rest", label: "Repos (s)", step: 5, min: 5, value: 60 },
    ]);
    expect(adjustFields({ duration: 120 })[0]).toMatchObject({ key: "duration", step: 30 });
    expect(adjustFields({ side: true })).toEqual([]);
    expect(adjustFields(undefined)).toEqual([]);
  });
  test("champ inchangé : intervalle conservé ; champ changé : nombre", () => {
    const planned = { sets: 3, reps: [8, 12] as [number, number], rest: 60 };
    expect(applyValues(planned, { sets: 2, reps: 8, rest: 60 })).toEqual({
      sets: 2,
      reps: [8, 12],
      rest: 60,
    });
    expect(applyValues(planned, { reps: 9 }).reps).toBe(9);
  });
  test("aperçu et absence de changement", () => {
    expect(adjustPreview({ sets: 3, reps: 10 }, { sets: 2, reps: 10 })).toBe(
      "Prévu : 3 × 10 rép. → Ajusté : 2 × 10 rép.",
    );
    expect(isNoChange({ sets: 3, reps: 10 }, { reps: 10, sets: 3 })).toBe(true);
    expect(isNoChange({ sets: 3, reps: 10 }, { sets: 2, reps: 10 })).toBe(false);
  });
});

describe("session-end", () => {
  const step = (state: "done" | "skipped") => ({ id: "abc", label: "x", state });
  test("faits", () => {
    expect(
      sessionFacts({
        durationSec: 24 * 60,
        steps: [...Array(10).fill(step("done")), step("skipped"), step("skipped")],
      }),
    ).toBe("24 min · 10 étapes faites · 2 passées");
    expect(sessionFacts({ durationSec: 20, steps: [step("done")] })).toBe(
      "moins d'1 min · 1 étape faite",
    );
  });
  test("douleur au-delà de 3 : ligne neutre", () => {
    expect(painLine(3)).toBeNull();
    expect(painLine(6)).toBe("Douleur notée : 6/10.");
  });
});
