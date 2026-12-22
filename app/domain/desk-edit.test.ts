import { describe, expect, it } from "vitest";
import { bumpDose, lowDose, setUnit, withDose } from "./dose-edit.ts";
import {
  insertStep,
  moveStepTo,
  phaseFor,
  replacementOrder,
  replaceStep,
} from "./replace-step.ts";
import { bumpRounds, fromRounds, roundsBlocker, toRounds } from "./rounds-edit.ts";
import { SeanceFrontmatter, type Exercise } from "./schema.ts";

const exo = (slug: string, more: Partial<Exercise> = {}): Exercise => ({
  slug,
  name: slug,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [],
  private: false,
  cues: [],
  notes: "",
  ...more,
});

const seance = (): SeanceFrontmatter => ({
  title: "T",
  phases: [
    { title: "Échauffement", steps: [{ id: "aaa", slug: "chat", label: "Chat" }] },
    {
      title: "Corps",
      steps: [
        {
          id: "bbb",
          slug: "pompe",
          label: "Pompe",
          detail: "3 × 8 lentes",
          dose: { sets: 3, reps: [8, 12], rest: 60 },
          days: ["lun"],
          status: "caution",
        },
        { id: "ccc", label: "Boire", detail: "un verre" },
      ],
    },
    { title: "Retour au calme", steps: [] },
  ],
});

describe("bumpDose", () => {
  it("décale une fourchette sans changer son écart", () => {
    expect(bumpDose({ reps: [8, 12] }, "reps", 1)).toEqual({ reps: [9, 13] });
    expect(bumpDose({ reps: [1, 3] }, "reps", -1)).toEqual({ reps: [1, 3] });
  });
  it("s'arrête au minimum", () => {
    expect(bumpDose({ hold: 5 }, "hold", -1)).toEqual({ hold: 5 });
    expect(bumpDose({ hold: 8 }, "hold", -1)).toEqual({ hold: 5 });
    expect(bumpDose({ hold: 3 }, "hold", -1)).toEqual({ hold: 3 });
    expect(bumpDose({ duration: 20 }, "duration", -1)).toEqual({ duration: 10 });
  });
  it("pose un repos au passage à deux séries, garde celui qui existe", () => {
    expect(bumpDose({ reps: 10 }, "sets", 1)).toEqual({ reps: 10, sets: 2, rest: 45 });
    expect(bumpDose({ sets: 1, rest: 90 }, "sets", 1)).toEqual({ sets: 2, rest: 90 });
  });
  it("retire le repos arrivé à zéro", () => {
    expect(bumpDose({ sets: 2, rest: 15 }, "rest", -1)).toEqual({ sets: 2 });
  });
  it("ne crée pas une unité absente", () => {
    expect(bumpDose({ sets: 2 }, "reps", 1)).toEqual({ sets: 2 });
  });
});

describe("dose", () => {
  it("change d'unité en gardant séries, repos et côté", () => {
    expect(setUnit({ sets: 3, reps: [8, 12], rest: 60, side: true }, "hold")).toEqual({
      sets: 3,
      rest: 60,
      side: true,
      hold: 30,
    });
    expect(setUnit(undefined, "reps")).toEqual({ reps: 10 });
  });
  it("part du bas des fourchettes", () => {
    expect(lowDose({ sets: [2, 3], reps: [8, 12], side: true })).toEqual({
      sets: 2,
      reps: 8,
      side: true,
      rest: 45,
    });
  });
  it("efface le texte affiché, sauf sur une ligne de texte seul", () => {
    const [, texted] = [seance().phases[1]!.steps[0]!, seance().phases[1]!.steps[1]!];
    expect(withDose(seance().phases[1]!.steps[0]!, { reps: 5 })).not.toHaveProperty("detail");
    expect(withDose(texted, { duration: 60 }).detail).toBe("un verre");
  });
});

describe("tours", () => {
  it("rend une phase acceptée par le format", () => {
    const s = seance();
    const { phase, changed } = toRounds(s.phases[1]!);
    expect(changed).toBe(true);
    expect(phase.steps[0]!.dose).toEqual({ hold: 30 });
    expect(phase.steps[0]).not.toHaveProperty("detail");
    s.phases[1] = phase;
    expect(SeanceFrontmatter.safeParse(s).success).toBe(true);
    expect(fromRounds(phase)).not.toHaveProperty("rounds");
  });
  it("refuse une phase avec un test, en le disant", () => {
    const p = { title: "Corps", steps: [{ id: "ttt", repere: "gainage", label: "Gainage" }] };
    expect(roundsBlocker(p)).toMatch(/test/);
    expect(roundsBlocker(seance().phases[1]!)).toBeNull();
  });
  it("borne les réglages", () => {
    const r = { count: 1, between: 0, rest: 600 };
    expect(bumpRounds(r, "count", -1).count).toBe(1);
    expect(bumpRounds(r, "between", 1).between).toBe(5);
    expect(bumpRounds(r, "rest", 1).rest).toBe(600);
  });
});

describe("remplacer", () => {
  it("donne un nouvel identifiant, garde séries et jours, retire texte et statut", () => {
    const r = replaceStep(seance(), "bbb", exo("dips", { dose: { reps: [5, 8], sets: 2 } }))!;
    const step = r.seance.phases[1]!.steps[0]!;
    expect(r.id).not.toBe("bbb");
    expect(step).toEqual({
      id: r.id,
      slug: "dips",
      label: "dips",
      dose: { sets: 3, reps: 5, rest: 45 },
      days: ["lun"],
    });
  });
  it("reste du temps dans une phase en tours", () => {
    const s = seance();
    s.phases[1] = toRounds(s.phases[1]!).phase;
    const r = replaceStep(s, "bbb", exo("dips", { dose: { reps: 5, sets: 2 } }))!;
    expect(SeanceFrontmatter.safeParse(r.seance).success).toBe(true);
  });
  it("classe même geste, puis muscles, puis le reste ; infaisables à la fin", () => {
    const target = exo("pompe", {
      movement: "pousser",
      muscles: { principal: ["poitrine"], aide: ["bras"] },
      zones: ["bras"],
    });
    const order = replacementOrder(
      target,
      [
        exo("squat"),
        exo("curl", { muscles: { principal: ["bras"], aide: [] } }),
        exo("barre-dips", { movement: "pousser", needs: ["barre"] }),
        exo("dips", { movement: "pousser" }),
        target,
      ],
      new Set(),
    );
    expect(order.map((e) => e.slug)).toEqual(["dips", "curl", "squat", "barre-dips"]);
  });
});

describe("places", () => {
  it("envoie chaque type dans sa phase", () => {
    const { phases } = seance();
    expect(phaseFor(phases, exo("x", { type: "mobilite" }))).toBe(0);
    expect(phaseFor(phases, exo("x"))).toBe(1);
    expect(phaseFor(phases, exo("x", { type: "souplesse" }))).toBe(2);
    expect(phaseFor([{ title: "Tout", steps: [] }], exo("x"))).toBe(0);
  });
  it("déplace dans la même phase et vers une autre", () => {
    const down = moveStepTo(seance(), "bbb", 1, 2)!;
    expect(down.phases[1]!.steps.map((s) => s.id)).toEqual(["ccc", "bbb"]);
    const other = moveStepTo(seance(), "bbb", 0, 0)!;
    expect(other.phases[0]!.steps.map((s) => s.id)).toEqual(["bbb", "aaa"]);
  });
  it("refuse un test dans une phase en tours", () => {
    const s = seance();
    s.phases[1] = toRounds(s.phases[1]!).phase;
    expect(insertStep(s, 1, 0, { id: "ttt", repere: "gainage", label: "G" })).toBeNull();
  });
});
