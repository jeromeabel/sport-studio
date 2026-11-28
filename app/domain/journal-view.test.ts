import { describe, expect, test } from "vitest";
import type { StepLog } from "./journal.ts";
import { reasonText, stepCounts, stepText } from "./journal-view.ts";

const step = (state: StepLog["state"], extra: Partial<StepLog> = {}): StepLog => ({
  id: "abc",
  label: "Pompes",
  state,
  ...extra,
});

describe("journal-view", () => {
  test("comptes : pluriels et partie passée omise à zéro", () => {
    expect(stepCounts([step("done"), step("done"), step("skipped"), step("skipped")])).toBe(
      "2 faites · 2 passées",
    );
    expect(stepCounts([step("done"), step("skipped")])).toBe("1 faite · 1 passée");
    expect(stepCounts([step("done")])).toBe("1 faite");
  });

  test("raisons en clair", () => {
    expect(reasonText("pain", 5)).toBe("douleur 5/10");
    expect(reasonText("time", undefined)).toBe("pas le temps");
    expect(reasonText("other", undefined)).toBe("autre");
    expect(reasonText(undefined, undefined)).toBe("autre");
  });

  test("texte d'étape : dose faite, ajusté, passée", () => {
    expect(stepText(step("done", { done: { sets: 3, reps: 10 }, adjusted: true }))).toBe(
      "3 × 10 rép. · ajusté",
    );
    expect(stepText(step("skipped", { reason: "time" }))).toBe("passée : pas le temps");
  });
});
