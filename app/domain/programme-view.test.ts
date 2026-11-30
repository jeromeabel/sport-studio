import { describe, expect, it } from "vitest";
import type { Bundle } from "./bundle";
import { bundleFixture } from "../test/fixtures/bundle";
import { estimateMinutes } from "./minutes";
import { programmeSummary, shortDate } from "./programme-view";

type Programme = NonNullable<Bundle["programme"]>;

const programme: Programme = {
  slug: "base",
  name: "Programme de base",
  start: "2026-11-30",
  weeks: 4,
  goal: "Régularité",
  rules: [{ title: "Règles", items: ["Un palier à la fois"] }],
  schedule: [1, 2, 3, 4].map((week) => ({
    week,
    block: 1,
    days: {
      lun: { items: [{ seance: "renfo", main: true }] },
      jeu: { items: [{ seance: "renfo", main: true }] },
      ven: { items: [{ activity: "karate", label: "Karaté" }] },
    },
    doses: {
      renfo: { planche: week >= 3 ? { sets: 2, hold: 40 } : { sets: 2, hold: 30 } },
    },
    changed:
      week === 1
        ? [{ seance: "renfo", step: "planche" }]
        : week === 3
          ? [
              { seance: "renfo", step: "planche" },
              { seance: "renfo", step: "planche" },
            ]
          : [],
  })),
};

const renfo = {
  slug: "renfo",
  title: "Renfo",
  type: "renfo" as const,
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "planche", label: "Planche", dose: { sets: 2, hold: 30 } },
        { id: "pompes", label: "Pompes", dose: { sets: 3, reps: 10, rest: 60 } },
      ],
    },
  ],
};

const bundle: Bundle = { ...bundleFixture, seances: [renfo], programme };
const at = (today: string) => programmeSummary({ bundle, today });

describe("programmeSummary", () => {
  it("semaine type : Renfo lun et jeu, une ligne, durée estimée", () => {
    const s = at("2026-12-01")!;
    const line = s.weekly.find((l) => l.key === "renfo")!;
    expect(s.weekly.filter((l) => l.seance === "renfo")).toHaveLength(1);
    expect(line.label).toBe("Renfo");
    expect(line.days).toEqual(["lun", "jeu"]);
    expect(line.type).toBe("renfo");
    expect(line.minutes).toBe(estimateMinutes(renfo));
  });

  it("activité sans lien : karaté ven, pas de seance", () => {
    const line = at("2026-12-01")!.weekly.find((l) => l.key === "activity:Karaté")!;
    expect(line.days).toEqual(["ven"]);
    expect(line.activity).toBe("karate");
    expect(line.seance).toBeUndefined();
    expect(s_order(at("2026-12-01")!)).toEqual(["renfo", "activity:Karaté"]);
  });

  it("avant le début : semaine 1, current null, phase before", () => {
    const s = at("2026-11-20")!;
    expect(s.phase).toBe("before");
    expect(s.current).toBeNull();
    expect(s.weekly.length).toBe(2);
  });

  it("pendant : current, début et fin", () => {
    const s = at("2026-12-09")!;
    expect(s).toMatchObject({
      phase: "during",
      current: 2,
      start: "2026-11-30",
      end: "2026-12-27",
    });
    expect(s.weeks).toBe(4);
  });

  it("après la fin : weekly vide", () => {
    const s = at("2026-12-28")!;
    expect(s.phase).toBe("after");
    expect(s.current).toBeNull();
    expect(s.weekly).toEqual([]);
    expect(s.rules).toHaveLength(1);
  });

  it("changes : semaine 3 → ['Planche 2 × 40 s'], semaine 1 jamais listée, doublons retirés", () => {
    expect(at("2026-12-01")!.changes).toEqual([{ week: 3, lines: ["Planche 2 × 40 s"] }]);
  });

  it("shortDate('2026-12-27') === '27 déc.'", () => {
    expect(shortDate("2026-12-27")).toBe("27 déc.");
    expect(shortDate("2026-11-30")).toBe("30 nov.");
  });

  it("pas de programme → null", () => {
    const rest: Partial<Bundle> = { ...bundle };
    delete rest.programme;
    expect(programmeSummary({ bundle: rest as Bundle, today: "2026-12-01" })).toBeNull();
  });
});

const s_order = (s: { weekly: { key: string }[] }) => s.weekly.map((l) => l.key);
