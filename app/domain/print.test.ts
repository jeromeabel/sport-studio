import { describe, expect, test } from "vitest";
import type { Bundle } from "./bundle";
import { MONTHS_FR, monthGrid, monthTitle, programmeMonths, seanceSheets } from "./print";
import type { Dose } from "./schema";

type Programme = NonNullable<Bundle["programme"]>;

const base: Dose = { sets: 3, reps: 10, rest: 60 };
const changed: Dose = { sets: 3, reps: 12, rest: 60 };

const week = (n: number): Programme["schedule"][number] => ({
  week: n,
  block: n <= 2 ? 1 : 2,
  days: {
    lun: { items: [{ seance: "renfo", main: true }] },
    mer: { items: [{ activity: "marche", label: "Marche" }, { seance: "bureau" }] },
    ven: { items: [{ seance: "renfo" }] },
  },
  doses: { renfo: { pompes: n <= 2 ? base : changed, gainage: { hold: 30 } } },
  changed: n === 3 ? [{ seance: "renfo", step: "pompes" }] : [],
});

const programme: Programme = {
  slug: "p",
  name: "P",
  start: "2026-11-23",
  weeks: 4,
  goal: "g",
  rules: [],
  schedule: [1, 2, 3, 4].map(week),
};

const bundle: Bundle = {
  manifest: { format: 1, compiledAt: "2026-11-01T08:00:00.000Z" },
  exos: [
    {
      slug: "pompe",
      name: "Pompe",
      type: "renfo",
      zones: [],
      equipment: [],
      cues: [],
      postures: [{ image: "postures/pompe.png", label: "haut" }],
    },
  ],
  seances: [
    {
      slug: "bureau",
      title: "Bureau",
      quick: true,
      phases: [
        { title: "Pause", steps: [{ id: "etire-nuque", label: "Nuque", detail: "5 tours" }] },
      ],
    },
    {
      slug: "renfo",
      title: "Renfo",
      phases: [
        {
          title: "Corps",
          subtitle: "sous-titre",
          steps: [
            {
              id: "pompes",
              slug: "pompe",
              label: "Pompes",
              detail: "3 × 10 pompes",
              dose: base,
              days: ["lun"],
            },
            {
              id: "gainage",
              slug: "inconnu",
              label: "Gainage",
              dose: { hold: 30 },
              status: "caution",
            },
            { id: "pause-1", label: "Pausée", status: "paused" },
          ],
        },
        { title: "Vide", steps: [{ id: "pause-2", label: "Pausée 2", status: "paused" }] },
      ],
    },
  ],
  programme,
  conseils: [],
};

const stepOf = (b: Bundle, w: number | null, adj = [] as Parameters<typeof seanceSheets>[2]) =>
  seanceSheets(b, w, adj)
    .find((s) => s.slug === "renfo")!
    .phases.flatMap((p) => p.steps);

describe("seanceSheets", () => {
  test("dose de la semaine, sinon detail d'origine", () => {
    expect(stepOf(bundle, 3).find((s) => s.id === "pompes")!.text).toBe("3 × 12 rép. · repos 60 s");
    expect(stepOf(bundle, 1).find((s) => s.id === "pompes")!.text).toBe("3 × 10 pompes");
  });
  test("ajustement : appliqué si sa base correspond, ignoré sinon", () => {
    const adj = [{ seance: "renfo", step: "pompes", basedOn: base, dose: { reps: 12 } }];
    expect(stepOf(bundle, 1, adj).find((s) => s.id === "pompes")!.text).toBe("12 rép.");
    expect(stepOf(bundle, 3, adj).find((s) => s.id === "pompes")!.text).toBe(
      "3 × 12 rép. · repos 60 s",
    );
  });
  test("paused absente, phase vidée retirée, caution signalée", () => {
    const r = seanceSheets(bundle, 1, []).find((s) => s.slug === "renfo")!;
    expect(r.phases.map((p) => p.title)).toEqual(["Corps"]);
    expect(r.phases[0]!.subtitle).toBe("sous-titre");
    expect(stepOf(bundle, 1).map((s) => s.id)).toEqual(["pompes", "gainage"]);
    expect(stepOf(bundle, 1).map((s) => s.caution)).toEqual([false, true]);
  });
  test("quick en dernier, plannedDays", () => {
    const sheets = seanceSheets(bundle, 1, []);
    expect(sheets.map((s) => s.slug)).toEqual(["renfo", "bureau"]);
    expect(sheets[0]!.quick).toBe(false);
    expect(sheets[1]!.quick).toBe(true);
    expect(sheets[0]!.plannedDays).toEqual(["lun", "ven"]);
  });
  test("image, jours", () => {
    const s = stepOf(bundle, 1);
    expect(s[0]!.image).toBe("postures/pompe.png");
    expect(s[0]!.days).toEqual(["lun"]);
    expect(s[1]!.image).toBeNull();
    expect(s[1]!.days).toEqual([]);
  });
  test("séance toute en pause : fiche présente, sans phase", () => {
    const b: Bundle = {
      ...bundle,
      seances: [
        {
          slug: "renfo",
          title: "Renfo",
          phases: [{ title: "Corps", steps: [{ id: "pause-1", label: "P", status: "paused" }] }],
        },
      ],
    };
    const sheets = seanceSheets(b, 1, []);
    expect(sheets).toHaveLength(1);
    expect(sheets[0]!.phases).toEqual([]);
  });
  test("programme présent, semaine null ou hors plage : plannedDays de la semaine 1", () => {
    expect(seanceSheets(bundle, null, [])[0]!.plannedDays).toEqual(["lun", "ven"]);
    expect(seanceSheets(bundle, 99, [])[0]!.plannedDays).toEqual(["lun", "ven"]);
  });
  test("sans programme : doses de base, pas de jours", () => {
    const sheets = seanceSheets({ ...bundle, programme: null }, null, []);
    expect(sheets[0]!.plannedDays).toEqual([]);
    expect(sheets[0]!.phases[0]!.steps[0]!.text).toBe("3 × 10 pompes");
  });
});

describe("mois", () => {
  const seances = bundle.seances;
  test("programmeMonths, monthTitle, MONTHS_FR", () => {
    expect(programmeMonths(programme)).toEqual(["2026-11", "2026-12"]);
    expect(monthTitle("2026-12")).toBe("décembre 2026");
    expect(MONTHS_FR).toHaveLength(12);
  });
  test("novembre 2026", () => {
    const rows = monthGrid(programme, seances, "2026-11");
    expect(rows).toHaveLength(6);
    const cells = rows.flatMap((r) => r.cells);
    const sun = cells.find((c) => c.date === "2026-11-22")!;
    expect(sun.inProgramme).toBe(false);
    expect(sun.items).toEqual([]);
    const mon = cells.find((c) => c.date === "2026-11-23")!;
    expect(rows.find((r) => r.cells.includes(mon))!.week).toBe(1);
    expect(mon.items).toEqual([{ label: "Renfo", main: true }]);
    const wed = cells.find((c) => c.date === "2026-11-25")!;
    expect(wed.items).toEqual([{ label: "Marche", main: true }]);
    expect(rows.find((r) => r.cells[0]!.date === "2026-10-26")!.week).toBeNull();
    expect(cells.find((c) => c.date === "2026-10-26")!.inMonth).toBe(false);
  });
  test("décembre 2026 : blockStart et fin", () => {
    const rows = monthGrid(programme, seances, "2026-12");
    const r = rows.find((x) => x.cells[0]!.date === "2026-12-07")!;
    expect(r.week).toBe(3);
    expect(r.blockStart).toBe(2);
    expect(rows.find((x) => x.cells[0]!.date === "2026-11-30")!.blockStart).toBeNull();
    const end = rows.flatMap((x) => x.cells).find((c) => c.date === "2026-12-21")!;
    expect(end.inProgramme).toBe(false);
  });
});
