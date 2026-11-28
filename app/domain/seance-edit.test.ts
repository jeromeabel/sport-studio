import { describe, expect, it } from "vitest";
import {
  addPhase,
  addStep,
  allStepIds,
  movePhase,
  moveStep,
  removePhase,
  removeStep,
  stepFromExercise,
  textStep,
  updateStep,
} from "./seance-edit.ts";
import type { Exercise, SeanceFrontmatter } from "./schema.ts";

const seance = (): SeanceFrontmatter => ({
  title: "T",
  phases: [
    {
      title: "A",
      steps: [
        { id: "aaa", label: "a1" },
        { id: "bbb", label: "a2", status: "caution" },
      ],
    },
    {
      title: "B",
      steps: [
        { id: "ccc", label: "b1" },
        { id: "ddd", label: "b2" },
      ],
    },
  ],
});

const ids = (s: SeanceFrontmatter) => s.phases.map((p) => p.steps.map((x) => x.id));

describe("seance-edit", () => {
  it("moveStep passe d'une phase à l'autre en gardant l'id", () => {
    const s = seance();
    expect(ids(moveStep(s, "ccc", -1))).toEqual([["aaa", "bbb", "ccc"], ["ddd"]]);
    expect(ids(moveStep(s, "bbb", 1))).toEqual([["aaa"], ["bbb", "ccc", "ddd"]]);
    expect(ids(moveStep(s, "aaa", -1))).toEqual(ids(s));
    expect(ids(moveStep(s, "ddd", 1))).toEqual(ids(s));
    expect(ids(moveStep(s, "aaa", 1))).toEqual([
      ["bbb", "aaa"],
      ["ccc", "ddd"],
    ]);
  });

  it("stepFromExercise évite une collision au premier tirage", () => {
    const e = { name: "Pompe", slug: "pompe", dose: { reps: 5 } } as unknown as Exercise;
    const calls = [new Uint8Array(6), new Uint8Array(6).fill(1)];
    let i = 0;
    const random = () => calls[Math.min(i++, 1)]!;
    const step = stepFromExercise(e, new Set(["aaaaaa"]), random);
    expect(step.id).toBe("bbbbbb");
    expect(step).toMatchObject({ slug: "pompe", label: "Pompe", dose: { reps: 5 } });
    expect(step.dose).not.toBe(e.dose);
  });

  it("textStep rend une étape sans slug", () => {
    expect(textStep("Marche", new Set()).label).toBe("Marche");
  });

  it("updateStep retire une clé à undefined", () => {
    const next = updateStep(seance(), "bbb", { status: undefined, detail: "x" });
    const st = next.phases[0]!.steps[1]!;
    expect("status" in st).toBe(false);
    expect(st.detail).toBe("x");
  });

  it("movePhase au bord est inchangé", () => {
    const s = seance();
    expect(movePhase(s, 0, -1)).toEqual(s);
    expect(movePhase(s, 1, 1)).toEqual(s);
    expect(movePhase(s, 0, 1).phases.map((p) => p.title)).toEqual(["B", "A"]);
  });

  it("aucune fonction ne mute son entrée", () => {
    const s = seance();
    const copy = structuredClone(s);
    addPhase(s, "C");
    removePhase(s, 0);
    movePhase(s, 0, 1);
    addStep(s, 0, { id: "zzz", label: "z" });
    removeStep(s, "aaa");
    updateStep(s, "aaa", { label: "x" });
    moveStep(s, "ccc", -1);
    expect(s).toEqual(copy);
    expect(allStepIds(s)).toEqual(new Set(["aaa", "bbb", "ccc", "ddd"]));
    expect(removePhase(s, 0).phases).toHaveLength(1);
    expect(addStep(s, 1, { id: "zzz", label: "z" }).phases[1]!.steps.at(-1)!.id).toBe("zzz");
    expect(ids(removeStep(s, "aaa"))[0]).toEqual(["bbb"]);
  });
});
