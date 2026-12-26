import { describe, expect, test } from "vitest";
import type { Exercise, SeanceFrontmatter } from "./schema.ts";
import { removeStep } from "./seance-edit.ts";
import { replaceStep } from "./replace-step.ts";
import { addChoices, precaution, similarExercises } from "./step-choices.ts";

const exo = (slug: string, more: Partial<Exercise> = {}): Exercise =>
  ({
    slug,
    name: slug,
    type: "renfo",
    zones: [],
    equipment: [],
    movement: "pousser",
    muscles: { principal: ["poitrine"], aide: [] },
    postures: [{ image: `${slug}.png`, label: "" }],
    cues: [],
    notes: "",
    private: false,
    dose: { sets: 3, reps: 10 },
    ...more,
  }) as unknown as Exercise;
const seance = (more: object = {}): SeanceFrontmatter => ({
  title: "A",
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "aaa", slug: "pompe", label: "Pompe", dose: { sets: 2, reps: 8 } },
        { id: "bbb", slug: "autre", label: "Autre" },
      ],
    },
  ],
  ...more,
});
const slugs = (l: Exercise[]) => l.map((e) => e.slug);
const all = { available: null, waiting: new Set<string>(), used: new Set<string>() };

describe("étape clé", () => {
  test("remplacer une étape clé fait suivre la clé et retire le mot", () => {
    const s = seance({ plan: { court: "A", cle: ["aaa", "bbb"], mot: "pompes" } });
    const done = replaceStep(s, "aaa", exo("dips"))!;
    expect(done.seance.plan).toEqual({ court: "A", cle: [done.id, "bbb"] });
  });
  test("remplacer une autre étape ne touche pas au plan", () => {
    const plan = { cle: ["aaa"], mot: "pompes" };
    expect(replaceStep(seance({ plan }), "bbb", exo("dips"))!.seance.plan).toEqual(plan);
  });
  test("retirer une étape clé la retire du plan", () => {
    const two = seance({ plan: { court: "A", cle: ["aaa", "bbb"], mot: "pompes" } });
    expect(removeStep(two, "aaa").plan).toEqual({ court: "A", cle: ["bbb"] });
    const one = seance({ plan: { cle: ["aaa"] } });
    expect(removeStep(one, "aaa").plan).toBeUndefined();
  });
});

describe("precaution", () => {
  test("garde seulement les parties qui préviennent", () => {
    expect(precaution("2 × 8 ; sans forcer ; coudes serrés")).toBe("sans forcer");
    expect(precaution("s'arrêter à la moindre gêne ; seulement si tout va bien")).toBe(
      "s'arrêter à la moindre gêne ; seulement si tout va bien",
    );
    expect(precaution("coudes serrés")).toBeUndefined();
    expect(precaution(undefined)).toBeUndefined();
  });
  test("suit l'étape remplacée", () => {
    const s = seance();
    s.phases[0]!.steps[0]!.detail = "2 × 8 ; sans aller au bout";
    const { seance: next } = replaceStep(s, "aaa", exo("dips"))!;
    expect(next.phases[0]!.steps[0]!.detail).toBe("sans aller au bout");
  });
});

describe("similarExercises", () => {
  const target = exo("pompe", { name: "Pompe au sol" });
  test("même type, même geste, même premier muscle", () => {
    const list = [
      target,
      exo("ok"),
      exo("type", { type: "mobilite" }),
      exo("geste", { movement: "tirer" }),
      exo("muscle", { muscles: { principal: ["mollets"], aide: [] } } as never),
    ];
    expect(slugs(similarExercises(target, list, all))).toEqual(["ok"]);
  });
  test("la même famille de nom d'abord, puis la même forme de dose, trois au plus", () => {
    const list = [
      exo("tenu", { dose: { hold: 30 } }),
      exo("reps-b"),
      exo("reps-a"),
      exo("inclinee", { name: "Pompe inclinée", dose: { hold: 20 } }),
    ];
    expect(slugs(similarExercises(target, list, all))).toEqual(["inclinee", "reps-a", "reps-b"]);
  });
  test("écarte déjà pris, sans image, matériel manquant et geste en attente", () => {
    const list = [
      exo("pris"),
      exo("sans-image", { postures: [] }),
      exo("barre", { needs: ["barre"] } as never),
      exo("attente"),
      exo("ok"),
    ];
    const o = {
      available: new Set<never>(),
      waiting: new Set(["attente"]),
      used: new Set(["pris"]),
    };
    expect(slugs(similarExercises(target, list, o))).toEqual(["ok"]);
    expect(similarExercises(target, list, { ...o, waiting: new Set(["pousser"]) })).toEqual([]);
  });
  test("sans muscle connu, compare la première zone", () => {
    const soft = { type: "souplesse", movement: undefined, muscles: undefined } as never;
    const t = exo("t", { ...(soft as object), zones: ["hanches"] });
    const list = [
      exo("h", { ...(soft as object), zones: ["hanches", "dos"] }),
      exo("c", { ...(soft as object), zones: ["cou"] }),
    ];
    expect(slugs(similarExercises(t, list, all))).toEqual(["h"]);
  });
});

describe("addChoices", () => {
  const o = {
    ...all,
    query: "",
    sorte: "force" as const,
    goals: new Set<string>(),
    sets: {},
    zones: [],
  };
  const mob = exo("mob", { type: "mobilite", movement: undefined, zones: ["hanches"] });
  const mob2 = exo("mob2", { type: "mobilite", movement: undefined, zones: ["epaules"] });
  const etir = exo("etir", { type: "souplesse", movement: undefined, zones: ["dos"] });
  const cardio = exo("saut", { type: "cardio", movement: undefined, zones: ["jambes"] });
  const list = [mob, mob2, etir, cardio, exo("pousse"), exo("tire", { movement: "tirer" })];

  test("propose selon la phase et la sorte de la séance", () => {
    expect(slugs(addChoices(list, { ...o, phase: "Échauffement" }))).toEqual(["mob", "mob2"]);
    expect(slugs(addChoices(list, { ...o, phase: "Retour au calme" }))).toEqual(["etir"]);
    expect(slugs(addChoices(list, { ...o, phase: "Corps" }))).toEqual(["pousse", "tire"]);
    expect(slugs(addChoices(list, { ...o, phase: "Corps", sorte: "souffle" }))).toEqual(["saut"]);
    expect(slugs(addChoices(list, { ...o, phase: "Corps", sorte: "souplesse" }))).toEqual([
      "mob",
      "mob2",
    ]);
  });
  test("la recherche regarde tout, par nom, sans accents", () => {
    const l = [...list, exo("e", { name: "Étirement du dos", type: "souplesse" })];
    expect(slugs(addChoices(l, { ...o, phase: "Corps", query: "etirement" }))).toEqual(["e"]);
    expect(addChoices(l, { ...o, phase: "Corps", query: "zzz" })).toEqual([]);
  });
  test("ce qui sert un objectif d'abord, puis le geste le moins travaillé", () => {
    const p = { ...o, phase: "Corps", sets: { pousser: 6 } };
    expect(slugs(addChoices(list, p))).toEqual(["tire", "pousse"]);
    expect(slugs(addChoices(list, { ...p, goals: new Set(["pousse"]) }))).toEqual([
      "pousse",
      "tire",
    ]);
  });
  test("un par geste avant un deuxième du même geste, cinq au plus", () => {
    const many = ["a", "b", "c", "d", "e", "f"].map((s) => exo(s));
    const got = slugs(
      addChoices([...many, exo("z", { movement: "tirer" })], { ...o, phase: "Corps" }),
    );
    expect(got).toHaveLength(5);
    expect(got.slice(0, 2)).toEqual(["a", "z"]);
  });
  test("échauffement : d'abord les zones du corps de séance", () => {
    const p = { ...o, phase: "Échauffement", zones: ["epaules"] };
    expect(slugs(addChoices(list, p))).toEqual(["mob2", "mob"]);
  });
  test("mains et doigts seulement en les cherchant", () => {
    const l = [exo("poing", { type: "mobilite", zones: ["poignets"] })];
    expect(addChoices(l, { ...o, phase: "Échauffement" })).toEqual([]);
    expect(slugs(addChoices(l, { ...o, phase: "Échauffement", query: "poing" }))).toEqual([
      "poing",
    ]);
  });
});
