import { describe, expect, it } from "vitest";
import {
  gestureText,
  loadText,
  seanceInWeek,
  seanceLoad,
  weekCoverage,
  weekRoles,
} from "./coverage.ts";
import type { DayPlan, Dose, Exercise, Seance, Step } from "./schema.ts";

const exo = (slug: string, over: Partial<Exercise> = {}): Exercise => ({
  slug,
  name: slug,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [],
  private: false,
  cues: [],
  notes: "",
  ...over,
});
const exercises = [
  exo("pompes", {
    movement: "pousser",
    muscles: { principal: ["poitrine"], aide: ["bras"] },
    joints: ["epaules", "coudes"],
  }),
  exo("tirage", {
    movement: "tirer",
    muscles: { principal: ["haut-du-dos", "bras"], aide: [] },
    joints: ["epaules"],
  }),
  exo("coquillage", { muscles: { principal: ["fessiers"], aide: [] } }),
  exo("pigeon", {
    type: "souplesse",
    muscles: { principal: ["fessiers"], aide: ["bras"] },
    joints: ["hanches"],
  }),
];

const step = (id: string, slug: string, over: Partial<Step> = {}): Step => ({
  id,
  slug,
  label: id,
  ...over,
});
const seance = (steps: Step[], slug = "s", title = "Corps"): Seance => ({
  slug,
  title: slug,
  notes: "",
  phases: [{ title, steps }],
});
const key = (s: string): DayPlan => ({ items: [{ seance: s, main: true }] });
const cover = (
  seances: Seance[],
  days: Record<string, DayPlan>,
  doses: Record<string, Record<string, Dose>> = {},
) => weekCoverage({ days, doses }, seances, exercises);
const gesture = (c: ReturnType<typeof cover>, m: string) =>
  c.gestures.find((g) => g.movement === m)!;

describe("weekCoverage : séries par geste", () => {
  it("additionne la dose résolue de la semaine, jour par jour ; les autres gestes restent à 0", () => {
    const c = cover(
      [seance([step("p1", "pompes", { dose: { sets: 2 } }), step("p2", "pompes")])],
      { mar: key("s"), sam: key("s") },
      { s: { p1: { sets: 3, reps: 8 }, p2: { reps: 8 } } },
    );
    expect(gesture(c, "pousser")).toEqual({
      movement: "pousser",
      sets: { mar: 4, sam: 4 },
      total: 8,
    });
    expect(gesture(c, "tirer")).toEqual({ movement: "tirer", sets: {}, total: 0 });
    expect(c.gestures).toHaveLength(10);
  });

  it("phase en tours : un tour = une série, ceux de la semaine d'abord", () => {
    const base = seance([step("p1", "pompes", { dose: { sets: 1, reps: 8 } })]);
    const tours: Seance = {
      ...base,
      phases: base.phases.map((p) => ({ ...p, rounds: { count: 3, between: 0, rest: 0 } })),
    };
    const week = { days: { lun: key("s") }, doses: { s: { p1: { sets: 1, reps: 8 } } } };
    expect(gesture(weekCoverage(week, [tours], exercises), "pousser").total).toBe(3);
    const four = { ...week, rounds: { s: { p1: 4 } } };
    expect(gesture(weekCoverage(four, [tours], exercises), "pousser").total).toBe(4);
  });

  it("borne basse d'un intervalle ; deux côtés = une série", () => {
    const c = cover(
      [seance([step("p1", "pompes")])],
      { lun: key("s") },
      {
        s: { p1: { sets: [2, 4], side: true } },
      },
    );
    expect(gesture(c, "pousser").total).toBe(2);
  });

  it("exclut pause, jour filtré, échauffement et étape sans exercice", () => {
    const c = cover(
      [
        seance([
          step("p1", "pompes", { status: "paused" }),
          step("p2", "pompes", { days: ["sam"] }),
          step("p3", "inconnu"),
          { id: "texte", label: "Texte" },
        ]),
        seance([step("p4", "pompes")], "e", "Échauffement"),
      ],
      { mar: { items: [{ seance: "s" }, { seance: "e" }, { activity: "velo", label: "Vélo" }] } },
    );
    expect(gesture(c, "pousser").total).toBe(0);
    expect(c.muscles.every((m) => Object.keys(m.days).length === 0)).toBe(true);
    expect(c.joints.every((j) => j.days.length === 0)).toBe(true);
  });

  it("renfo sans geste : nommé une fois, pas compté ; la souplesse n'y est pas", () => {
    const c = cover([seance([step("coquillage", "coquillage"), step("pig", "pigeon")])], {
      lun: key("s"),
      mer: key("s"),
    });
    expect(c.unsorted).toEqual(["coquillage"]);
    expect(c.gestures.every((g) => g.total === 0)).toBe(true);
  });
});

describe("weekCoverage : muscles et articulations", () => {
  it("par jour : principal l'emporte sur aide, aide sur souplesse", () => {
    const c = cover(
      [
        seance([step("p1", "pompes"), step("t1", "tirage"), step("pig", "pigeon")]),
        seance([step("p1", "pompes"), step("pig", "pigeon")], "t"),
      ],
      { lun: key("s"), mer: key("t") },
    );
    const days = (m: string) => c.muscles.find((x) => x.muscle === m)!.days;
    expect(days("bras")).toEqual({ lun: "principal", mer: "aide" });
    expect(days("fessiers")).toEqual({ lun: "souplesse", mer: "souplesse" });
    expect(days("mollets")).toEqual({});
    expect(c.joints.find((j) => j.joint === "epaules")!.days).toEqual(["lun", "mer"]);
  });

  it("weekRoles : la place la plus forte de la semaine, muscles non travaillés absents", () => {
    const muscles = [
      { muscle: "bras" as const, days: { lun: "aide" as const, mer: "principal" as const } },
      { muscle: "fessiers" as const, days: { lun: "souplesse" as const, mar: "aide" as const } },
      { muscle: "mollets" as const, days: {} },
    ];
    expect(weekRoles({ muscles })).toEqual({ bras: "principal", fessiers: "aide" });
  });
});

describe("gestureText", () => {
  it("un fait : séries par geste, puis les zéros nommés et les étapes non comptées", () => {
    const c = cover(
      [seance([step("p1", "pompes"), step("t1", "tirage"), step("coquillage", "coquillage")])],
      { lun: key("s") },
      { s: { p1: { sets: 6 }, t1: { sets: 1 } } },
    );
    expect(gestureText(c)).toBe(
      "Pousser 6 séries, tirer 1. À zéro : cuisses, arrière des hanches, tronc de face, tronc de côté, tronc en rotation, mollets. Sans geste, non comptées : coquillage.",
    );
  });

  it("un petit geste est compté s'il est prévu, jamais nommé à zéro", () => {
    const list = [...exercises, exo("clam", { movement: "cotes-hanches" })];
    const s = seance([step("c1", "clam")]);
    const days = { lun: key("s") };
    expect(gestureText(weekCoverage({ days, doses: {} }, [s], list))).toMatch(
      /^Côtés des hanches 1 série\. /,
    );
    expect(gestureText(cover([seance([step("p1", "pompes")])], days))).not.toMatch(
      /côtés des hanches|rotation d'épaule/i,
    );
  });

  it("une seule série au singulier ; rien de prévu : une phrase", () => {
    const one = cover([seance([step("p1", "pompes")])], { lun: key("s") });
    expect(gestureText(one)).toMatch(/^Pousser 1 série\. /);
    expect(gestureText(cover([], {}))).toBe("Aucune série de renfo prévue.");
  });
});

describe("seanceLoad : une séance seule", () => {
  it("compte les séries par geste, hors échauffement et hors pause", () => {
    const load = seanceLoad(
      {
        phases: [
          { title: "Échauffement", steps: [step("e", "tirage")] },
          {
            title: "Corps",
            steps: [
              step("a", "tirage", { status: "paused" }),
              step("b", "pompes", { dose: { sets: [3, 4] } }),
              step("c", "pigeon"),
            ],
          },
        ],
      },
      exercises,
    );
    expect(load.gestures).toEqual([{ movement: "pousser", sets: 3, exercises: ["pompes"] }]);
    expect(load.roles).toEqual({ poitrine: "principal", bras: "aide", fessiers: "souplesse" });
    expect(loadText(load)).toBe("Pousser 3 séries");
  });

  it("dans une phase à tours, un tour = une série", () => {
    const load = seanceLoad(
      {
        phases: [
          {
            title: "Corps",
            rounds: { count: 3, between: 0, rest: 0 },
            steps: [step("a", "pompes")],
          },
        ],
      },
      exercises,
    );
    expect(load.gestures[0]!.sets).toBe(3);
  });

  it("nomme un exercice posé deux fois, sauf à des jours différents", () => {
    const twice = (days?: [Step["days"], Step["days"]]) =>
      seanceLoad(
        seance([
          step("a", "pompes", days && { days: days[0] }),
          step("b", "pompes", days && { days: days[1] }),
        ]),
        exercises,
      ).twice;
    expect(twice()).toEqual(["pompes"]);
    expect(twice([["lun"], ["mar"]])).toEqual([]);
  });

  it("nomme le renfo sans geste ; sans geste compté, pas de texte", () => {
    const load = seanceLoad(seance([step("a", "coquillage")]), exercises);
    expect(load.unsorted).toEqual(["coquillage"]);
    expect(loadText(load)).toBe("");
  });
});

describe("seanceInWeek : répété, complété, absent", () => {
  it("compare aux autres séances de la semaine", () => {
    const load = seanceLoad(seance([step("a", "pompes"), step("b", "tirage")]), exercises);
    const r = seanceInWeek(load, [seance([step("c", "tirage")], "autre")], exercises);
    expect(r.alone).toEqual(["pousser"]);
    expect(r.shared).toEqual([{ movement: "tirer", seances: ["autre"] }]);
    expect(r.missing).not.toContain("tirer");
    expect(r.missing).not.toContain("cotes-hanches");
    expect(r.missing.length).toBeGreaterThan(0);
  });
});
