import { describe, expect, test } from "vitest";
import type { JournalEntry } from "./journal.ts";
import { objectifView, type ObjectifContext } from "./objectif-view.ts";
import type { Objectif } from "./profil.ts";
import type { Repere } from "./reperes.ts";
import type { Exercise, Programme, Seance } from "./schema.ts";

const gainage = {
  slug: "gainage",
  kind: "temps",
  label: "Gainage",
  how: [],
  every: 1,
  order: 1,
  paliers: [30, 45, 60],
  objectifs: ["tenir"],
} as Repere;
const marche = {
  ...gainage,
  slug: "marche",
  kind: "palier",
  paliers: ["Au mur", "Libre"],
  images: ["mur.png", null],
} as Repere;
const seance = (slug: string, steps: object[], over: object = {}) =>
  ({
    slug,
    title: slug,
    type: "renfo",
    notes: "",
    phases: [{ title: "Corps", steps }],
    ...over,
  }) as unknown as Seance;
const SEANCES = [
  seance("renfo-a", [{ id: "p1", slug: "planche", label: "Planche", dose: { sets: 2, hold: 20 } }]),
  seance("bilan", [{ id: "t1", repere: "gainage", label: "Test" }]),
];
const jours = {
  lun: { items: [{ seance: "renfo-a" }] },
  mer: { items: [{ activity: "velo", label: "Vélo", minutes: [20, 30] }] },
};
const programme = (over: object = {}) =>
  ({
    slug: "p",
    name: "P",
    start: "2026-11-30",
    weeks: 3,
    goal: "",
    rules: [],
    notes: "",
    blocks: [
      { weeks: 2, days: jours, changes: [] },
      {
        weeks: 1,
        days: { ...jours, sam: { items: [{ seance: "bilan" }] } },
        changes: [{ seance: "renfo-a", step: "p1", dose: { sets: 3, hold: 20 } }],
      },
    ],
    ...over,
  }) as unknown as Programme;
const EX = [
  { slug: "planche", name: "Planche", type: "renfo", postures: [], zones: [] },
] as unknown as Exercise[];
const but: Objectif = { id: "tenir", texte: "tenir longtemps", rang: "prioritaire" };
const releve = (date: string, value: number, over: object = {}) =>
  ({
    kind: "releve",
    id: date,
    date,
    repere: "gainage",
    label: "",
    value,
    text: "",
    unit: "temps",
    ...over,
  }) as unknown as JournalEntry;
const ctx = (over: Partial<ObjectifContext> = {}): ObjectifContext => ({
  reperes: [gainage, marche],
  entries: [],
  programme: programme(),
  seances: SEANCES,
  exercises: EX,
  today: "2026-12-02",
  ...over,
});

describe("où on en est", () => {
  test("jamais mesuré : on le dit, et la suite est de le mesurer", () => {
    const v = objectifView(but, ctx());
    expect(v.now).toEqual({ value: null, state: "none", date: null });
    expect(v.next).toBe("Savoir d'où tu pars");
    expect(v.steps.map((s) => s.state)).toEqual(["next", "next", "next"]);
  });

  test("mesuré : étapes passées, étape tenue, suivante", () => {
    const v = objectifView(but, ctx({ entries: [releve("2026-12-01", 50)] }));
    expect(v.now).toEqual({ value: "50 s", state: "measured", date: "2026-12-01" });
    expect(v.steps.map((s) => s.state)).toEqual(["past", "here", "next"]);
    expect(v.next).toBe("1 min");
  });

  test("sous la première étape : aujourd'hui ouvre le chemin", () => {
    const v = objectifView(but, ctx({ entries: [releve("2026-12-01", 20)] }));
    expect(v.steps.map((s) => [s.text, s.state])).toEqual([
      ["20 s", "here"],
      ["30 s", "next"],
      ["45 s", "next"],
      ["1 min", "next"],
    ]);
  });

  test("déclaré n'est pas mesuré ; « je ne sais pas » ne compte pas ; effacé non plus", () => {
    const at = (over: object) =>
      objectifView(but, ctx({ entries: [releve("2026-12-01", 30, over)] }));
    expect(at({ mode: "declare" }).now.state).toBe("declared");
    expect(at({ mode: "inconnu", value: 0 }).now.state).toBe("none");
    expect(at({ removed: true }).now.state).toBe("none");
  });

  test("au bout du chemin : tenir", () => {
    const v = objectifView(but, ctx({ entries: [releve("2026-12-01", 70)] }));
    expect(v.next).toBe("Tenir ce résultat");
  });

  test("un poids se dit en kilos, depuis la première pesée", () => {
    const poids = { ...gainage, slug: "poids", kind: "poids", paliers: [2, 4] } as Repere;
    const kg = (date: string, value: number) =>
      releve(date, value, { repere: "poids", unit: "poids" });
    const v = objectifView(
      but,
      ctx({ reperes: [poids], entries: [kg("2026-11-01", 80), kg("2026-12-01", 77.5)] }),
    );
    expect(v.now.value).toBe("77,5 kg");
    expect(v.steps.map((s) => [s.text, s.state])).toEqual([
      ["78 kg", "here"],
      ["76 kg", "next"],
    ]);
    expect(v.next).toBe("76 kg");
    expect(v.tile).toBe("kg");
  });

  test("poids visés écrits dans l'objectif : le chemin finit au but", () => {
    const poids = { ...gainage, slug: "poids", kind: "poids", paliers: [2, 4] } as Repere;
    const at = (kg: number) =>
      objectifView(
        { ...but, paliers: [78, 76] },
        ctx({
          reperes: [poids],
          entries: [releve("2026-12-01", kg, { repere: "poids", unit: "poids" })],
        }),
      );
    expect(at(80).steps.map((s) => [s.text, s.state])).toEqual([
      ["80 kg", "here"],
      ["78 kg", "next"],
      ["76 kg", "next"],
    ]);
    expect(at(77).next).toBe("76 kg");
    expect(at(76).done).toBe(true);
  });

  test("dit avant toute mesure : déclaré, placé sur le chemin ; une mesure l'emporte", () => {
    const said = { ...but, declare: { texte: "35 s", valeur: 35, date: "2026-11-20" } };
    const v = objectifView(said, ctx());
    expect(v.now).toEqual({ value: "35 s", state: "declared", date: "2026-11-20" });
    expect(v.steps.map((s) => s.state)).toEqual(["here", "next", "next"]);
    expect(v.next).toBe("45 s");
    const measured = objectifView(said, ctx({ entries: [releve("2026-12-01", 50)] }));
    expect(measured.now).toMatchObject({ value: "50 s", state: "measured" });
  });

  test("dit sans chiffre : montré, mais pas placé", () => {
    const v = objectifView({ ...but, declare: { texte: "Un peu" } }, ctx());
    expect(v.now).toEqual({ value: "Un peu", state: "declared", date: null });
    expect(v.steps.every((s) => s.state === "next")).toBe(true);
    expect(v.next).toBe("Savoir d'où tu pars");
  });

  test("textes d'un niveau : ils valent à ce niveau, pas après", () => {
    const o: Objectif = {
      ...but,
      test: "marche",
      niveaux: [
        { niveau: 0, suite: "Essayer", quand: "Au prochain essai" },
        { niveau: 1, valeur: "{n} essais", suite: "5 essais", avant: 5, note: "Doucement." },
      ],
    };
    const at = (value: number, amount?: number) =>
      objectifView(
        o,
        ctx({
          entries: [releve("2026-12-01", value, { repere: "marche", unit: "palier", amount })],
        }),
      );
    const none = objectifView(o, ctx());
    expect([none.next, none.when, none.note]).toEqual(["Essayer", "Au prochain essai", null]);
    expect([at(1, 3).now.value, at(1, 3).next, at(1, 3).note]).toEqual([
      "3 essais",
      "5 essais",
      "Doucement.",
    ]);
    expect(at(1, 5).next).toBe("Libre");
    expect(at(1).now.value).toBe("Au mur");
    expect([at(2).now.value, at(2).next, at(2).note]).toEqual(["Libre", "Tenir ce résultat", null]);
  });

  test("le test nommé passe avant ceux qui suivent ; un test en pause ne suit plus", () => {
    expect(objectifView({ ...but, test: "marche" }, ctx()).test?.slug).toBe("marche");
    const paused = { ...gainage, status: "paused" } as Repere;
    expect(objectifView(but, ctx({ reperes: [paused, marche] })).test?.slug).toBe("marche");
  });

  test("sans test : les étapes de la note, sans dire où on est", () => {
    const v = objectifView({ ...but, etapes: ["Un côté", "Deux côtés"] }, ctx({ reperes: [] }));
    expect(v.test).toBeNull();
    expect(v.steps.map((s) => s.state)).toEqual(["next", "next"]);
    expect(v.next).toBe("Un côté");
    expect(v.tile).toBe("—");
  });

  test("titre : le but écrit, sinon le nom court, sinon le texte", () => {
    expect(objectifView(but, ctx()).title).toBe("tenir longtemps");
    expect(objectifView({ ...but, court: "Tenir" }, ctx()).title).toBe("Tenir");
    expect(objectifView({ ...but, court: "Tenir", titre: "Tenir 1 min" }, ctx()).title).toBe(
      "Tenir 1 min",
    );
  });
});

describe("prochain test", () => {
  test("le premier à venir, test prévu ou bilan", () => {
    expect(objectifView(but, ctx()).nextTest).toBe("2026-12-19");
    const p = programme({ tests: [{ week: 2, day: "mar", repere: "gainage" }] });
    expect(objectifView(but, ctx({ programme: p })).nextTest).toBe("2026-12-08");
    expect(objectifView(but, ctx({ programme: p, today: "2026-12-09" })).nextTest).toBe(
      "2026-12-19",
    );
  });
  test("noté aujourd'hui : c'est le suivant ; plus rien : aucun", () => {
    const done = ctx({ today: "2026-12-19", entries: [releve("2026-12-19", 40)] });
    expect(objectifView(but, done).nextTest).toBeNull();
    expect(objectifView(but, ctx({ programme: null })).nextTest).toBeNull();
  });
});

describe("dans le plan", () => {
  const aimed = programme({ objectifs: [{ id: "tenir", cibles: ["renfo-a", "velo"] }] });

  test("visé : les jours de ses cibles, semaines et doses", () => {
    const v = objectifView({ ...but, exercices: ["planche"] }, ctx({ programme: aimed }));
    expect(v.plan).toBe("aims");
    expect(v.days[0]).toMatchObject({
      day: "lun",
      items: [
        {
          name: "renfo-a",
          weeks: "chaque semaine",
          exercise: "Planche",
          dose: "2 × 20 s → 3 × 20 s",
        },
      ],
    });
    expect(v.days[2]!.items[0]).toMatchObject({ name: "Vélo", dose: "20 à 30 min" });
    expect(v.days[5]!.items).toEqual([]);
  });

  test("pas visé mais travaillé : y touche ; le bilan ne travaille rien", () => {
    const v = objectifView({ ...but, exercices: ["planche"] }, ctx());
    expect(v.plan).toBe("touches");
    expect(v.days.filter((d) => d.items.length).map((d) => d.day)).toEqual(["lun"]);
  });

  test("ni l'un ni l'autre, ou pas de plan : rien", () => {
    expect(objectifView(but, ctx()).plan).toBe("none");
    expect(objectifView(but, ctx({ programme: null })).days.every((d) => !d.items.length)).toBe(
      true,
    );
  });
});

describe("dose montrée", () => {
  const plan = programme({ objectifs: [] });
  const o: Objectif = { ...but, exercices: ["planche"] };
  const steps = [
    { id: "e1", slug: "planche", label: "Facile", dose: { hold: 8 } },
    { id: "p1", slug: "planche", label: "Planche", dose: { sets: 2, hold: 20 } },
  ];
  const doseOn = (over: object = {}) =>
    objectifView(
      o,
      ctx({ programme: plan, seances: [seance("renfo-a", steps, over), SEANCES[1]!] }),
    ).days[0]!.items[0]!.dose;

  test("le vrai travail, pas l'échauffement", () => {
    expect(doseOn()).toBe("2 × 20 s → 3 × 20 s");
  });
  test("l'exercice clé de la séance l'emporte", () => {
    expect(doseOn({ plan: { cle: ["e1"] } })).toBe("8 s");
  });
  test("une activité nommée par l'objectif compte : le plan y touche", () => {
    const v = objectifView({ ...but, activites: ["velo"] }, ctx({ programme: plan }));
    expect(v.plan).toBe("touches");
    expect(v.days[2]!.items[0]!.dose).toBe("20 à 30 min");
  });
});

describe("longueur : sans paliers", () => {
  const taille = {
    ...gainage,
    slug: "taille",
    kind: "longueur",
    label: "Taille",
    paliers: [],
  } as Repere;
  const cm = releve("2026-12-01", 90.5, { repere: "taille", unit: "longueur" });

  test("le résultat en centimètres, ni chemin au bout ni suite inventée", () => {
    const v = objectifView(but, ctx({ reperes: [taille], entries: [cm] }));
    expect(v.tile).toBe("cm");
    expect(v.now.value).toBe("90,5 cm");
    expect(v.done).toBe(false);
    expect(v.next).toBeNull();
    expect(v.steps).toEqual([{ text: "90,5 cm", image: null, state: "here" }]);
  });
});
