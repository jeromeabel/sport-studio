import { describe, expect, it } from "vitest";
import type { Bundle } from "./bundle";
import { bundleFixture } from "../test/fixtures/bundle";
import { estimateMinutes } from "./minutes";
import { programGrid, programmeLinkSub, programmeSummary, shortDate } from "./programme-view";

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
const s_order = (s: { weekly: { key: string }[] }) => s.weekly.map((l) => l.key);

/** Programme d'une semaine dont les jours sont donnés tels quels. */
const oneWeek = (days: Programme["schedule"][number]["days"]): Bundle => ({
  ...bundle,
  programme: {
    ...programme,
    weeks: 1,
    schedule: [{ week: 1, block: 1, days, doses: {}, changed: [] }],
  },
});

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

  it("ordre : l'élément principal du jour d'abord, puis les autres dans l'ordre du jour", () => {
    const b = oneWeek({
      lun: {
        items: [
          { activity: "marche", label: "Marche" },
          { seance: "renfo", main: true },
        ],
      },
      mar: { items: [{ activity: "karate", label: "Karaté" }] },
    });
    const s = programmeSummary({ bundle: b, today: "2026-11-30" })!;
    expect(s_order(s)).toEqual(["renfo", "activity:Marche", "activity:Karaté"]);
  });

  it("séance absente du bundle : libellé = slug, ni type ni durée", () => {
    const b = oneWeek({ lun: { items: [{ seance: "disparue", main: true }] } });
    const [line] = programmeSummary({ bundle: b, today: "2026-11-30" })!.weekly;
    expect(line).toEqual({ key: "disparue", label: "disparue", seance: "disparue", days: ["lun"] });
  });

  it("pas de programme → null", () => {
    const rest: Partial<Bundle> = { ...bundle };
    delete rest.programme;
    expect(programmeSummary({ bundle: rest as Bundle, today: "2026-12-01" })).toBeNull();
  });
});

describe("programmeLinkSub", () => {
  const base = { goal: "Régularité", start: "2026-11-30", weeks: 4 };
  it("en cours : « Semaine n sur N · objectif »", () => {
    expect(programmeLinkSub({ ...base, current: 2, phase: "during" })).toBe(
      "Semaine 2 sur 4 · Régularité",
    );
  });
  it("avant le début : la date de début", () => {
    expect(programmeLinkSub({ ...base, current: null, phase: "before" })).toBe(
      "Commence le 30 nov. · Régularité",
    );
  });
  it("après la fin : « Terminé » ; objectif vide : rien après", () => {
    expect(programmeLinkSub({ ...base, goal: " ", current: null, phase: "after" })).toBe("Terminé");
  });
});

describe("programGrid", () => {
  const grid = (today: string, entries: Parameters<typeof programGrid>[0]["entries"] = []) =>
    programGrid({ bundle, today, entries });

  it("une ligne par semaine, sept cases lun → dim", () => {
    const g = grid("2026-12-02");
    expect(g.map((w) => w.week)).toEqual([1, 2, 3, 4]);
    expect(g[0]!.cells.map((c) => c.day)).toEqual([
      "lun",
      "mar",
      "mer",
      "jeu",
      "ven",
      "sam",
      "dim",
    ]);
    expect(g[0]!.cells[0]).toMatchObject({ kind: "seance", seance: "renfo", date: "2026-11-30" });
    expect(g[1]!.cells[0]!.date).toBe("2026-12-07");
  });

  it("jour sans élément = libre ; activité nommée", () => {
    const [w1] = grid("2026-12-02");
    expect(w1!.cells[1]).toMatchObject({ kind: "rest", label: "Libre", done: false });
    expect(w1!.cells[4]).toMatchObject({ kind: "activity", label: "Karaté" });
  });

  it("semaine en cours repérée ; aucune hors programme", () => {
    expect(grid("2026-12-09").map((w) => w.current)).toEqual([false, true, false, false]);
    expect(grid("2027-02-01").some((w) => w.current)).toBe(false);
  });

  it("fait vient du journal, un jour passé non fait n'est pas signalé", () => {
    const entries = [
      { id: "e1", kind: "seance", date: "2026-11-30", seance: "renfo", steps: [] },
    ] as unknown as Parameters<typeof programGrid>[0]["entries"];
    const [w1] = grid("2026-12-09", entries);
    expect(w1!.cells[0]!.done).toBe(true);
    expect(w1!.cells[3]!.done).toBe(false);
  });

  it("sans programme : vide", () => {
    expect(
      programGrid({ bundle: { ...bundle, programme: null }, today: "2026-12-02", entries: [] }),
    ).toEqual([]);
  });
});
