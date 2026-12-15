import { describe, expect, test } from "vitest";
import type { Programme, Seance } from "../../domain/schema";
import { dayPanelModel } from "./day";

const seances: Seance[] = [
  {
    slug: "renfo",
    title: "Renfo",
    type: "renfo",
    notes: "",
    phases: [
      {
        title: "Corps",
        steps: [
          { id: "planche", label: "Planche", dose: { sets: 2, hold: 30, rest: 60 } },
          { id: "gainage", label: "Gainage", dose: { sets: 1, hold: 20 }, status: "caution" },
          { id: "pont", label: "Pont", dose: { sets: 2, reps: 12 }, days: ["lun"] },
          { id: "reve", label: "Rêve", dose: { sets: 1, reps: 5 }, status: "paused" },
        ],
      },
    ],
  },
  { slug: "bureau", title: "Pause bureau", notes: "", phases: [] },
];

const programme: Programme = {
  slug: "p",
  name: "P",
  goal: "Régularité",
  notes: "",
  start: "2026-11-30",
  weeks: 4,
  rules: [],
  blocks: [
    {
      weeks: 2,
      days: {
        lun: { items: [{ seance: "renfo", main: true }] },
        jeu: { note: "Doucement", items: [{ seance: "bureau" }, { seance: "renfo", main: true }] },
      },
      changes: [],
    },
    {
      weeks: 2,
      days: { lun: { items: [{ seance: "renfo", main: true }] } },
      changes: [{ seance: "renfo", step: "planche", dose: { sets: 2, hold: 40, rest: 60 } }],
    },
  ],
};

describe("dayPanelModel", () => {
  test("tests prévus du jour : seulement ceux de la semaine et du jour", () => {
    const withTests = {
      ...programme,
      tests: [
        { week: 1, day: "jeu" as const, repere: "pompes" },
        { week: 2, day: "jeu" as const, repere: "marche" },
      ],
    };
    expect(dayPanelModel(withTests, seances, "2026-12-03", "2026-12-03")!.tests).toEqual([
      "pompes",
    ]);
    expect(dayPanelModel(programme, seances, "2026-12-03", "2026-12-03")!.tests).toEqual([]);
  });

  test("jeudi semaine 1, aujourd'hui : titre, sous-titre, clé et optionnels", () => {
    const m = dayPanelModel(programme, seances, "2026-12-03", "2026-12-03")!;
    expect(m.title).toBe("Jeudi 3 décembre");
    expect(m.subtitle).toBe("Aujourd'hui · semaine 1 · bloc 1 (semaines 1 et 2)");
    expect(m.blockIndex).toBe(0);
    expect(m.main).toMatchObject({ slug: "renfo", title: "Renfo", type: "renfo" });
    expect(m.optionals).toEqual([{ index: 0, label: "Pause bureau" }]);
    expect(m.note).toBe("Doucement");
  });

  test("autre jour que aujourd'hui : pas de « Aujourd'hui »", () => {
    const m = dayPanelModel(programme, seances, "2026-12-03", "2026-12-01")!;
    expect(m.subtitle).toBe("Semaine 1 · bloc 1 (semaines 1 et 2)");
  });

  test("lundi semaine 3 : planche changée par le bloc 2, pas le gainage", () => {
    const m = dayPanelModel(programme, seances, "2026-12-14", "2026-12-14")!;
    expect(m.blockIndex).toBe(1);
    const planche = m.main!.doses.find((d) => d.label === "Planche")!;
    expect(planche).toMatchObject({ dose: "2 × 40 s · repos 60 s", changedBy: 2 });
    expect(m.main!.doses.find((d) => d.label === "Gainage")!.changedBy).toBeUndefined();
  });

  test("étape caution marquée, paused gardée avec sa marque, filtre par jour", () => {
    const m = dayPanelModel(programme, seances, "2026-12-03", "2026-12-03")!;
    const doses = m.main!.doses;
    expect(doses.find((d) => d.label === "Gainage")!.caution).toBe(true);
    expect(doses.find((d) => d.label === "Rêve")!.paused).toBe(true);
    expect(doses.find((d) => d.label === "Pont")).toBeUndefined();
    expect(m.main!.count).toBe(2);
  });

  test("jour sans clé : pas de main ; hors programme : null", () => {
    expect(dayPanelModel(programme, seances, "2026-12-01", "2026-12-01")!.main).toBeUndefined();
    expect(dayPanelModel(programme, seances, "2027-03-01", "2026-12-01")).toBeNull();
    expect(dayPanelModel(programme, seances, "2026-11-23", "2026-12-01")).toBeNull();
  });

  test("clé = activité : mainActivity, pas de main, hors optionnels", () => {
    const p2: Programme = {
      ...programme,
      blocks: [
        {
          weeks: 4,
          days: {
            mer: {
              items: [
                { activity: "marche", label: "Marche 30 min", main: true },
                { seance: "bureau" },
              ],
            },
          },
          changes: [],
        },
      ],
    };
    const m = dayPanelModel(p2, seances, "2026-12-02", "2026-12-02")!;
    expect(m.main).toBeUndefined();
    expect(m.mainActivity).toEqual({ label: "Marche 30 min" });
    expect(m.optionals).toEqual([{ index: 1, label: "Pause bureau" }]);
  });
});
