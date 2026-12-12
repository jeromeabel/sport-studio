import { describe, expect, test } from "vitest";
import { celebratePhrase, celebrationOf } from "./celebrate.ts";
import type { SeanceEntry } from "./journal.ts";
import { bundleFixture } from "../test/fixtures/bundle.ts";

const entry: SeanceEntry = {
  kind: "seance",
  id: "e1",
  date: "2026-11-23",
  seance: "renfo",
  durationSec: 42 * 60,
  note: "",
  steps: [
    { id: "a", state: "done" },
    { id: "b", state: "done" },
    { id: "c", state: "skipped" },
  ],
} as unknown as SeanceEntry;
const at = { bundle: bundleFixture, entries: [entry], id: "e1", today: "2026-11-23" };

describe("celebrate", () => {
  test("phrase stable dans la journée, autre le lendemain", () => {
    expect(celebratePhrase("2026-11-23")).toBe(celebratePhrase("2026-11-23"));
    expect(celebratePhrase("2026-11-23")).not.toBe(celebratePhrase("2026-11-24"));
  });

  test("durée, exercices faits (les passés ne comptent pas), jours tenus", () => {
    const c = celebrationOf(at)!;
    expect(c.facts[0]).toBe("42 min · 2 exercices");
    expect(c.facts.at(-1)).toBe("1 jour tenu cette semaine");
  });

  test("déclarée : pas de durée inventée", () => {
    const declared = { ...entry, status: "declared", steps: [] } as SeanceEntry;
    expect(celebrationOf({ ...at, entries: [declared] })!.facts.join()).not.toContain("min");
  });

  test("entrée introuvable (annulée) : rien à montrer", () => {
    expect(celebrationOf({ ...at, id: "x" })).toBeNull();
  });
});
