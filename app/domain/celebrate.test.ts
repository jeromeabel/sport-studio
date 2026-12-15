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
    expect(celebratePhrase("2026-11-23")).toEqual(celebratePhrase("2026-11-23"));
    expect(celebratePhrase("2026-11-23")).not.toEqual(celebratePhrase("2026-11-24"));
  });

  test("une citation garde son auteur jusqu'à l'écran", () => {
    const days = Array.from({ length: 12 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const quoted = days.find((d) => celebratePhrase(d).author !== undefined)!;
    const c = celebrationOf({ ...at, entries: [{ ...entry, date: quoted }] })!;
    expect(c.author).toBe(celebratePhrase(quoted).author);
    expect(days.some((d) => celebratePhrase(d).author === undefined)).toBe(true);
  });

  test("durée, exercices faits (les passés ne comptent pas), jours tenus", () => {
    const c = celebrationOf(at)!;
    expect(c.facts[0]).toBe("42 min · 2 exercices");
    expect(c.facts.at(-1)).toBe("1 jour tenu sur 2 prévus cette semaine");
  });

  test("seul un jour non prévu tenu : « Et 1 jour en plus »", () => {
    const off = { ...entry, id: "e2", date: "2026-11-26" };
    const c = celebrationOf({ ...at, entries: [off], id: "e2", today: "2026-11-26" })!;
    expect(c.facts.at(-1)).toBe("Et 1 jour en plus");
  });

  test("déclarée : pas de durée inventée", () => {
    const declared = { ...entry, status: "declared", steps: [] } as SeanceEntry;
    expect(celebrationOf({ ...at, entries: [declared] })!.facts.join()).not.toContain("min");
  });

  test("entrée introuvable (annulée) : rien à montrer", () => {
    expect(celebrationOf({ ...at, id: "x" })).toBeNull();
  });

  test("séance de bilan : pas de fête, même déclarée", () => {
    const seance = {
      slug: "bilan",
      title: "Bilan",
      phases: [{ name: "Tests", steps: [{ id: "t", label: "Test", repere: "planche" }] }],
    };
    const bundle = { ...bundleFixture, seances: [...bundleFixture.seances, seance] };
    const done = { ...entry, seance: "bilan" } as SeanceEntry;
    const declared = { ...done, status: "declared", steps: [] } as SeanceEntry;
    expect(celebrationOf({ ...at, bundle: bundle as never, entries: [done] })).toBeNull();
    expect(celebrationOf({ ...at, bundle: bundle as never, entries: [declared] })).toBeNull();
  });
});
