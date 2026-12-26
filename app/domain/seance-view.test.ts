import { describe, expect, test } from "vitest";
import { planState } from "../web/studio/plan-fixture";
import type { ListContext } from "./seance-list";
import type { Seance, Step } from "./schema";
import {
  bodyPhase,
  dayIn,
  detailLines,
  goalExercises,
  seancePhases,
  stepWeeks,
} from "./seance-view";

const ctx = (over: object = {}): ListContext => {
  const { studio } = planState({}, over);
  return {
    programme: studio.programmes[0]!,
    seances: studio.seances,
    exercises: studio.exercises,
  };
};
const seance = (steps: object[], phase: object = {}): Seance =>
  ({
    ...ctx().seances[0]!,
    phases: [{ title: "Corps", steps: steps as Step[], ...phase }],
  }) as Seance;

describe("detailLines", () => {
  test("une ligne par consigne, sans la dose déjà écrite en tête", () => {
    expect(detailLines("2 × 8, dos plat ; souffle en montant", true)).toEqual([
      "Dos plat",
      "Souffle en montant",
    ]);
    expect(detailLines("30 s", true)).toEqual([]);
    expect(detailLines("10 rép.", true)).toEqual([]);
    expect(detailLines("8 / côté, coude haut", true)).toEqual(["Coude haut"]);
  });
  test("sans dose réglée, le texte garde ses chiffres", () => {
    expect(detailLines("30 s", false)).toEqual(["30 s"]);
  });
  test("une flèche se lit en mots, un détail vide ne donne rien", () => {
    expect(detailLines("facile → pieds serrés", false)).toEqual(["Facile : passer à pieds serrés"]);
    expect(detailLines(undefined, true)).toEqual([]);
  });
});

describe("seancePhases", () => {
  test("les doses sont celles de la semaine montrée", () => {
    const c = ctx();
    const dose = (week: number | null) => seancePhases(c, c.seances[0]!, week)[0]!.steps[0]!.dose;
    expect(dose(1)).toBe("2 × 8");
    expect(dose(4)).toBe("3 × 8");
    expect(dose(null)).toBe("2 × 8");
  });
  test("la dose dit « fois », et « / côté » quand elle se fait de chaque côté", () => {
    const s = seance([
      { id: "a", label: "Menton", dose: { reps: 10 } },
      { id: "b", label: "Rotation", dose: { reps: 8, side: true } },
      { id: "c", label: "Planche", dose: { sets: 2, hold: 30, side: true } },
    ]);
    expect(seancePhases(ctx(), s, null)[0]!.steps.map((x) => x.dose)).toEqual([
      "10 fois",
      "8 fois / côté",
      "2 × 30 s / côté",
    ]);
  });
  test("sans dose : « Libre » ; un test et une étape à surveiller le disent", () => {
    const s = seance([
      { id: "a", label: "Marche" },
      { id: "b", label: "Gainage", repere: "gainage" },
      { id: "c", label: "Fente", status: "paused", dose: { sets: 2, reps: 8 } },
      { id: "d", label: "Pompe", status: "caution", dose: { sets: 2, reps: 8 } },
    ]);
    expect(seancePhases(ctx(), s, null)[0]!.steps.map((x) => [x.kind, x.dose])).toEqual([
      ["step", "Libre"],
      ["test", "Test"],
      ["care", "Voir avec le soignant"],
      ["care", "Voir avec le soignant"],
    ]);
  });
  test("une phase à tours donne son nombre de tours", () => {
    const s = seance([{ id: "a", label: "Marche" }], { rounds: { count: 3 } });
    expect(seancePhases(ctx(), s, null)[0]!.rounds).toBe(3);
  });
});

describe("stepWeeks", () => {
  test("les semaines de même dose tiennent sur une ligne", () => {
    const c = ctx();
    expect(stepWeeks(c, c.seances[0]!, "p1")).toEqual([
      { weeks: "Semaines 1 à 3", dose: "2 × 8" },
      { weeks: "Semaine 4", dose: "3 × 8" },
    ]);
  });
  test("une seule dose : « Chaque semaine »", () => {
    const c = ctx({
      blocks: [{ weeks: 4, days: { mar: { items: [{ seance: "renfo-a" }] } }, changes: [] }],
    });
    expect(stepWeeks(c, c.seances[0]!, "p1")).toEqual([{ weeks: "Chaque semaine", dose: "2 × 8" }]);
  });
  test("posée sur aucun jour (quotidienne, hors du plan) : rien, la note se règle sur place", () => {
    const c = ctx();
    expect(stepWeeks(c, c.seances[1]!, "m1")).toEqual([]);
    expect(stepWeeks({ ...c, programme: null }, c.seances[0]!, "p1")).toEqual([]);
  });
});

test("bodyPhase : la phase « Corps », sinon la première", () => {
  expect(bodyPhase([{ title: "Échauffement" }, { title: "Corps de séance" }])).toBe(1);
  expect(bodyPhase([{ title: "Tour" }, { title: "Fin" }])).toBe(0);
});

test("goalExercises : ceux des séances visées par un objectif du plan", () => {
  expect([...goalExercises(ctx())]).toEqual(["pompe-essai"]);
  expect([...goalExercises({ ...ctx(), programme: null })]).toEqual([]);
});

test("dayIn : le jour de la séance dans la semaine, rien pour une quotidienne", () => {
  expect(dayIn(ctx(), "renfo-a", 2)).toBe("mar");
  expect(dayIn(ctx(), "chaque-jour", 2)).toBeNull();
  expect(dayIn(ctx(), "renfo-a", null)).toBeNull();
});
