import { describe, expect, test } from "vitest";
import { checkStudio } from "../../domain/studio";
import type { Seance } from "../../domain/schema";
import { loadStudioFiles } from "../../node/load";
import { previewExercise, previewSeance } from "./preview";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));
const seance = (slug: string): Seance => studio.seances.find((s) => s.slug === slug)!;
const stepOf = (p: ReturnType<typeof previewSeance>, id: string) =>
  p.phases.flatMap((ph) => ph.steps).find((s) => s.id === id);

describe("previewSeance", () => {
  test("semaine 3 du programme en cours : dose du bloc 2, week 3", () => {
    const p = previewSeance(studio, seance("renfo-demo"), "2026-12-15");
    expect(p.week).toBe(3);
    expect(stepOf(p, "planche")?.dose).toBe("2 × 40 s · repos 60 s");
  });

  test("semaine 1 : texte de la note", () => {
    const p = previewSeance(studio, seance("renfo-demo"), "2026-11-30");
    expect(p.week).toBe(1);
    expect(stepOf(p, "planche")?.dose).toBe("2 × 30 s, repos 60 s");
  });

  test("séance hors programme : dose de base, week null", () => {
    const p = previewSeance(studio, seance("renfo-demo-leger"), "2026-12-15");
    expect(p.week).toBeNull();
  });

  test("étape paused retirée, caution marquée, plan aligné", () => {
    const base = seance("renfo-demo");
    const form: Seance = {
      ...base,
      phases: base.phases.map((ph) => ({
        ...ph,
        steps: ph.steps.map((s) => (s.id === "pont" ? { ...s, status: "paused" as const } : s)),
      })),
    };
    const p = previewSeance(studio, form, "2026-12-15");
    expect(stepOf(p, "pont")).toBeUndefined();
    expect(stepOf(p, "gainage")?.caution).toBe(true);
    expect(stepOf(p, "planche")?.caution).toBe(false);
    expect(p.plan.map((s) => s.step.id)).not.toContain("pont");
    expect(p.plan.find((s) => s.step.id === "gainage")?.caution).toBe(true);
  });

  test("étapes en pause comptées", () => {
    expect(previewSeance(studio, seance("renfo-demo"), "2026-12-15").paused).toBe(0);
    const base = seance("renfo-demo");
    const form: Seance = {
      ...base,
      phases: base.phases.map((ph) => ({
        ...ph,
        steps: ph.steps.map((s) =>
          s.id === "pont" || s.id === "planche" ? { ...s, status: "paused" as const } : s,
        ),
      })),
    };
    expect(previewSeance(studio, form, "2026-12-15").paused).toBe(2);
  });

  test("posture : URL du studio ; image absente du disque → ni URL ni posture au plan", () => {
    const ok = previewSeance(studio, seance("renfo-demo"), "2026-12-15");
    expect(stepOf(ok, "planche")?.posture).toContain("planche.png");
    const missing = ["catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable"];
    const p = previewSeance(studio, seance("renfo-demo"), "2026-12-15", missing);
    expect(stepOf(p, "planche")?.posture).toBeUndefined();
    expect(p.plan.find((s) => s.step.id === "planche")?.exo?.postures).toEqual([]);
  });

  test("titre, sous-titre, exo", () => {
    const p = previewSeance(studio, seance("renfo-demo"), "2026-12-15");
    expect(p.title).toBe("Renfo démo");
    expect(p.subtitle).toBe("Renfo · 5 exercices");
    expect(stepOf(p, "planche")?.exo).toBe("planche");
    expect(stepOf(p, "marche")?.exo).toBeUndefined();
  });

  test("formulaire en cours : la dose modifiée l'emporte sans programme", () => {
    const base = seance("renfo-demo-leger");
    const form: Seance = {
      ...base,
      phases: [{ title: "X", steps: [{ id: "abc", label: "A", dose: { sets: 3, reps: 5 } }] }],
    };
    const p = previewSeance(studio, form, "2026-12-15");
    expect(stepOf(p, "abc")?.dose).toBe("3 × 5 rép.");
  });
});

describe("previewExercise", () => {
  test("fiche de la planche", () => {
    const e = studio.exercises.find((x) => x.slug === "planche")!;
    const p = previewExercise(studio, e);
    expect(p.name).toBe(e.name);
    expect(p.cues).toEqual(e.cues);
    expect(p.conseils).toHaveLength(1);
    expect(p.conseils[0]).toContain("Moi");
    expect(p.conseils[0]).toContain("Garder le souffle calme");
    expect(p.posture?.label).toBe(e.postures[0]!.label);
    expect(p.posture?.url).toContain(e.postures[0]!.image);
  });

  test("variantes de la note, dans la fiche et dans l'étape", () => {
    const e = studio.exercises.find((x) => x.slug === "planche")!;
    const notes = "Variantes et repères :\n\n- Plus dur : pieds surélevés\n";
    expect(previewExercise(studio, { ...e, notes }).variants).toEqual([
      "Plus dur : pieds surélevés",
    ]);
    expect(previewExercise(studio, { ...e, notes: "" }).variants).toEqual([]);
    const changed = {
      ...studio,
      exercises: studio.exercises.map((x) => (x === e ? { ...x, notes } : x)),
    };
    const p = previewSeance(changed, seance("renfo-demo"), "2026-12-15");
    expect(p.plan.find((s) => s.step.id === "planche")?.exo?.variants).toEqual([
      "Plus dur : pieds surélevés",
    ]);
  });

  test("image absente du disque : pas de posture", () => {
    const e = studio.exercises.find((x) => x.slug === "planche")!;
    const missing = ["catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable"];
    expect(previewExercise(studio, e, missing).posture).toBeUndefined();
  });
});
