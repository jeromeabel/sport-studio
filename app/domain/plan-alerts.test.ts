import { describe, expect, test } from "vitest";
import { parseNote, serializeNote } from "./note.ts";
import { groupAlerts, planAlerts, splitAlerts, type PlanAlert } from "./plan-alerts.ts";
import type { PlanContext } from "./plan-grid.ts";
import type { Regle } from "./regles.ts";
import {
  ProgrammeFrontmatter,
  type Block,
  type Day,
  type DayItem,
  type Dose,
  type Exercise,
  type Movement,
  type Programme,
  type Seance,
  type Step,
} from "./schema.ts";

const exo = (slug: string, movement?: Movement, type: Exercise["type"] = "renfo") =>
  ({ slug, name: `Exo ${slug}`, type, ...(movement && { movement }) }) as Exercise;
const EXOS = [
  exo("squat", "cuisses"),
  exo("mollet", "mollets"),
  exo("pompe", "pousser"),
  exo("tirage", "tirer"),
  exo("gainage", "tronc-face"),
  exo("etire", undefined, "souplesse"),
];
const st = (slug: string, dose: Dose, more: Partial<Step> = {}): Step => ({
  id: `id-${slug}`,
  slug,
  label: `Geste ${slug}`,
  dose,
  ...more,
});
const se = (slug: string, steps: Step[], more: Partial<Seance> = {}): Seance => ({
  slug,
  title: slug.toUpperCase(),
  notes: "",
  type: "renfo",
  phases: [{ title: "Corps", steps }],
  ...more,
});
const it_ = (slug: string): DayItem => ({ seance: slug });
const velo = (minutes?: [number, number]): DayItem => ({
  activity: "velo",
  label: "Vélo",
  ...(minutes && { minutes }),
});
type B = Partial<Block> & Pick<Block, "days">;
const days = (d: Partial<Record<Day, DayItem[]>>): Block["days"] =>
  Object.fromEntries(Object.entries(d).map(([k, items]) => [k, { items }]));
const ctx = (seances: Seance[], blocks: B[], more: Partial<Programme> = {}): PlanContext => {
  const all = blocks.map((b) => ({ weeks: 1, changes: [], ...b }));
  return {
    seances,
    exercises: EXOS,
    programme: {
      slug: "plan",
      name: "Plan",
      start: "2030-01-07",
      weeks: all.reduce((n, b) => n + b.weeks, 0),
      goal: "",
      rules: [],
      notes: "",
      blocks: all,
      ...more,
    },
  };
};
const of = (genre: string, c: PlanContext, regles: Regle[] = []): PlanAlert[] =>
  planAlerts(c, regles).filter((a) => a.key.startsWith(`${genre}:`));

describe("suite", () => {
  const pair = (slug: string, a: number, b: number) =>
    of(
      "suite",
      ctx(
        [se("un", [st(slug, { sets: a, reps: 8 })]), se("deux", [st(slug, { sets: b, reps: 8 })])],
        [{ days: days({ lun: [it_("un")], mar: [it_("deux")] }) }],
      ),
    );

  test("jambes : 3 séries deux jours de suite", () => {
    const [a, ...others] = pair("squat", 3, 3);
    expect(others).toEqual([]);
    expect(a).toMatchObject({
      key: "suite:jambes:mar:s1",
      title: "Jambes : lundi et mardi de suite",
      origin: "Règle du projet",
      cells: [
        { week: 1, day: "lun" },
        { week: 1, day: "mar" },
      ],
    });
    expect(a!.fix).toBeUndefined();
    expect(pair("squat", 3, 2)).toEqual([]);
  });

  test("tronc : même seuil", () => {
    expect(pair("gainage", 3, 3)).toHaveLength(1);
    expect(pair("gainage", 2, 3)).toEqual([]);
  });

  test("pousser : seulement au-delà de 6 en tout", () => {
    expect(pair("pompe", 3, 3)).toEqual([]);
    expect(pair("pompe", 4, 3)).toHaveLength(1);
  });

  test("cuisses et mollets comptent ensemble", () => {
    const c = ctx(
      [se("un", [st("squat", { sets: 2, reps: 8 }), st("mollet", { sets: 1, reps: 8 })])],
      [{ days: days({ lun: [it_("un")], mar: [it_("un")] }) }],
    );
    expect(of("suite", c)).toHaveLength(1);
  });

  test("dimanche puis lundi : avis en semaine 2", () => {
    const c = ctx(
      [se("un", [st("squat", { sets: 3, reps: 8 })])],
      [{ days: days({ dim: [it_("un")] }) }, { days: days({ lun: [it_("un")] }) }],
    );
    expect(of("suite", c)).toMatchObject([
      {
        key: "suite:jambes:lun:s2",
        cells: [
          { week: 1, day: "dim" },
          { week: 2, day: "lun" },
        ],
      },
    ]);
  });

  test("échauffement, étape en pause ou d'un autre jour : pas comptés", () => {
    const s3 = { sets: 3, reps: 8 };
    const cases: Seance[] = [
      se("un", [], { phases: [{ title: "Échauffement", steps: [st("squat", s3)] }] }),
      se("un", [st("squat", s3, { status: "paused" })]),
      se("un", [st("squat", s3, { days: ["lun"] })]),
    ];
    for (const s of cases) {
      const c = ctx([s], [{ days: days({ lun: [it_("un")], mar: [it_("un")] }) }]);
      expect(of("suite", c)).toEqual([]);
    }
  });

  test("phase en tours : les tours de la semaine sont des séries", () => {
    const s = se("un", [], {
      phases: [
        {
          title: "Corps",
          rounds: { count: 2, between: 0, rest: 0 },
          steps: [st("squat", { duration: 30 })],
        },
      ],
    });
    const d = days({ lun: [it_("un")], mer: [it_("un")], jeu: [it_("un")] });
    const c = ctx(
      [s],
      [{ days: d }, { days: d, rounds: [{ seance: "un", step: "id-squat", count: 3 }] }],
    );
    expect(of("suite", c).map((a) => a.key)).toEqual(["suite:jambes:jeu:s2"]);
  });
});

describe("double", () => {
  const f = (slug: string, type: Seance["type"]) => se(slug, [st("etire", { hold: 30 })], { type });

  test("deux séances de force le même jour", () => {
    const at = { days: days({ mer: [it_("un"), it_("deux")] }) };
    expect(of("double", ctx([f("un", "renfo"), f("deux", "renfo")], [at]))).toMatchObject([
      {
        key: "double:mer:s1",
        title: "Deux séances de force le mercredi",
        cells: [{ week: 1, day: "mer" }],
      },
    ]);
    expect(of("double", ctx([f("un", "renfo"), f("deux", "souplesse")], [at]))).toEqual([]);
  });
});

describe("hausse", () => {
  const d = days({ lun: [it_("un")] });
  const rise = (from: Dose, to: Dose, more: Partial<Step> = {}) =>
    of(
      "hausse",
      ctx(
        [se("un", [st("squat", from, more)])],
        [{ days: d }, { days: d, changes: [{ seance: "un", step: "id-squat", dose: to }] }],
      ),
    );
  const r = (sets: number, reps: number): Dose => ({ sets, reps });

  test("une répétition ou une série : rien", () => {
    expect(rise(r(3, 8), r(3, 9))).toEqual([]);
    expect(rise(r(3, 8), r(4, 8))).toEqual([]);
    expect(rise(r(4, 8), r(3, 8))).toEqual([]);
  });

  test("deux répétitions : la correction plafonne", () => {
    expect(rise(r(3, 8), r(3, 10))).toMatchObject([
      {
        key: "hausse:un/id-squat:s2",
        title: "Geste squat : de 3 × 8 à 3 × 10",
        cells: [{ week: 2, day: "lun" }],
        fix: {
          kind: "dose",
          week: 2,
          seance: "un",
          step: "id-squat",
          dose: r(3, 9),
          label: "Mettre 3 × 9",
        },
      },
    ]);
  });

  test.each([
    [r(3, 8), r(4, 9), r(4, 8)],
    [r(3, 8), r(5, 8), r(4, 8)],
    [r(3, 12), r(5, 8), r(4, 8)],
    [
      { sets: 3, reps: [8, 10] },
      { sets: 3, reps: [10, 12] },
      { sets: 3, reps: [9, 11] },
    ],
    [{ hold: 30 }, { hold: 50, side: true }, { hold: 45, side: true }],
    [{ duration: 60 }, { duration: 120 }, { duration: 90 }],
    [{ reps: 8 }, { sets: 3, reps: 8 }, { sets: 2, reps: 8 }],
  ] as [Dose, Dose, Dose][])("%j → %j : corrigé en %j, qui ne prévient plus", (a, b, fixed) => {
    expect(rise(a, b)[0]!.fix).toMatchObject({ dose: fixed });
    expect(rise(a, fixed)).toEqual([]);
  });

  test("tenue : 15 s de plus rien, durée : 30 s de plus rien", () => {
    expect(rise({ hold: 30 }, { hold: 45 })).toEqual([]);
    expect(rise({ duration: 60 }, { duration: 90 })).toEqual([]);
  });

  test("unité changée : rien à comparer", () => {
    expect(rise({ sets: 3, reps: 8 }, { sets: 3, hold: 30 })).toEqual([]);
  });

  test("séance absente une semaine : comparée à la dernière où elle existe", () => {
    const c = ctx(
      [se("un", [st("squat", r(3, 8))])],
      [
        { weeks: 2, days: d },
        { days: {}, changes: [{ seance: "un", step: "id-squat", dose: r(3, 10) }] },
        { days: d },
      ],
    );
    expect(of("hausse", c).map((a) => a.key)).toEqual(["hausse:un/id-squat:s4"]);
  });

  test("étape en prudence : pas de correction, voir avec le soignant", () => {
    const [a] = rise(r(3, 8), r(3, 10), { status: "caution" });
    expect(a!.fix).toBeUndefined();
    expect(a!.why.endsWith("Voir avec le soignant.")).toBe(true);
  });

  test("étape en pause ou disparue : rien", () => {
    expect(rise(r(3, 8), r(3, 12), { status: "paused" })).toEqual([]);
    const c = ctx(
      [se("un", [st("squat", r(3, 8))])],
      [{ days: d }, { days: d, changes: [{ seance: "un", step: "perdue", dose: r(9, 9) }] }],
    );
    expect(of("hausse", c)).toEqual([]);
  });

  test("tours : un de plus rien, deux de plus avis", () => {
    const s = (status?: Step["status"]) =>
      se("un", [], {
        phases: [
          {
            title: "Corps",
            rounds: { count: 3, between: 0, rest: 0 },
            steps: [st("squat", { duration: 30 }), st("pompe", { duration: 30 }, { status })],
          },
        ],
      });
    const go = (count: number, status?: Step["status"]) =>
      of(
        "hausse",
        ctx(
          [s(status)],
          [{ days: d }, { days: d, rounds: [{ seance: "un", step: "id-squat", count }] }],
        ),
      );
    expect(go(4)).toEqual([]);
    expect(go(5)).toMatchObject([
      {
        key: "hausse:un/id-squat/tours:s2",
        title: "UN : de 3 tours à 5 tours",
        fix: { kind: "rounds", week: 2, seance: "un", step: "id-squat", count: 4 },
      },
    ]);
    expect(go(5, "caution")[0]!.fix).toBeUndefined();
  });

  test("activité : 10 min de plus rien, au-delà avis", () => {
    const go = (to: [number, number]) =>
      of(
        "hausse",
        ctx([], [{ days: days({ sam: [velo([30, 40])] }) }, { days: days({ sam: [velo(to)] }) }]),
      );
    expect(go([40, 50])).toEqual([]);
    expect(go([50, 60])).toMatchObject([
      {
        key: "hausse:velo:sam:s2",
        fix: { kind: "minutes", week: 2, day: "sam", minutes: [40, 50], label: "Mettre 40–50 min" },
      },
    ]);
  });
});

describe("equilibre", () => {
  const go = (push: number, pull: number) =>
    of(
      "equilibre",
      ctx(
        [se("un", [st("pompe", { sets: push, reps: 8 }), st("tirage", { sets: pull, reps: 8 })])],
        [{ days: days({ lun: [it_("un")] }) }],
      ),
    );
  test("une série d'écart rien, deux avis", () => {
    expect(go(7, 6)).toEqual([]);
    expect(go(8, 6)).toMatchObject([{ key: "equilibre:s1", origin: "Usage, sans source" }]);
  });
});

describe("tests", () => {
  const bilan = se("bilan", [{ id: "id-test", repere: "pompes", label: "Pompes" }]);
  const t = (day: Day) => ({ week: 1, day, repere: "pompes" });

  test("trois jours : le test seul rejoint un jour déjà pris", () => {
    const c = ctx([bilan], [{ days: days({ sam: [it_("bilan")] }) }], {
      tests: [t("lun"), t("mer")],
    });
    expect(of("tests", c)).toMatchObject([
      {
        key: "tests:s1",
        title: "3 jours de tests dans la semaine",
        cells: [{ day: "lun" }, { day: "mer" }, { day: "sam" }],
        fix: { kind: "test", from: { week: 1, day: "lun" }, to: "sam" },
      },
    ]);
  });

  test("deux jours : rien ; aucune place : pas de correction", () => {
    expect(of("tests", ctx([], [{ days: {} }], { tests: [t("lun"), t("mer")] }))).toEqual([]);
    const plein = ctx([], [{ days: {} }], { tests: [t("lun"), t("mer"), t("ven")] });
    expect(of("tests", plein)).toHaveLength(1);
    expect(of("tests", plein)[0]!.fix).toBeUndefined();
  });
});

describe("perso", () => {
  const regle = (r: Partial<Regle>): Regle => ({
    id: "r-un",
    genre: "attente",
    cible: "velo",
    pourquoi: "Parce que.",
    origine: "moi",
    ...r,
  });
  const c = ctx(
    [se("un", [st("pompe", { sets: 1, reps: 8 })])],
    [{ days: days({ lun: [velo([30, 50])], mar: [velo([30, 40])], jeu: [it_("un")] }) }],
  );

  test("pas de suite", () => {
    expect(of("perso", c, [regle({ genre: "pas-de-suite" })])).toMatchObject([
      {
        key: "perso:r-un:mar:s1",
        title: "Vélo : lundi et mardi de suite",
        why: "Parce que.",
        origin: "Choix noté dans Profil",
      },
    ]);
    expect(of("perso", c, [regle({ genre: "pas-de-suite", cible: "un" })])).toEqual([]);
  });

  test("nombre par semaine", () => {
    const max = (valeur: number) => of("perso", c, [regle({ genre: "max-semaine", valeur })]);
    expect(max(2)).toEqual([]);
    expect(max(1)).toMatchObject([
      { key: "perso:r-un:s1", title: "Vélo : 2 jours dans la semaine, 1 au plus" },
    ]);
  });

  test("minutes : la correction plafonne", () => {
    expect(of("perso", c, [regle({ genre: "max-minutes", valeur: 40 })])).toMatchObject([
      {
        key: "perso:r-un:lun:s1",
        title: "Vélo : plus de 40 min",
        fix: { kind: "minutes", week: 1, day: "lun", minutes: [30, 40] },
      },
    ]);
  });

  test.each([
    ["un", "UN"],
    ["pompe", "Exo pompe"],
    ["pousser", "Pousser"],
  ])("attente sur %s", (cible, name) => {
    expect(of("perso", c, [regle({ cible, origine: "soignant" })])).toMatchObject([
      {
        key: "perso:r-un:s1",
        title: `${name} : en attente`,
        origin: "Avis d'un soignant",
        cells: [{ week: 1, day: "jeu" }],
      },
    ]);
  });

  test("usage sans source ; cible absente du plan : rien", () => {
    expect(of("perso", c, [regle({ origine: "usage" })])[0]!.origin).toBe("Usage, sans source");
    expect(of("perso", c, [regle({ cible: "karate" })])).toEqual([]);
  });
});

describe("clés", () => {
  const regles: Regle[] = [
    { id: "r-un", genre: "attente", cible: "squat", pourquoi: "secret", origine: "moi" },
  ];
  const c = ctx(
    [se("un", [st("squat", { sets: 3, reps: 8 })])],
    [
      { weeks: 2, days: days({ lun: [it_("un")], mar: [it_("un")] }) },
      {
        days: days({ lun: [it_("un")], mar: [it_("un")] }),
        changes: [{ seance: "un", step: "id-squat", dose: { sets: 3, reps: 12 } }],
      },
    ],
  );

  test("mêmes clés après un aller-retour de la note, sans texte", () => {
    const { slug, notes, ...front } = c.programme;
    const back = ProgrammeFrontmatter.parse(parseNote(serializeNote(front, notes)).data);
    const keys = planAlerts(c, regles).map((a) => a.key);
    expect(
      planAlerts({ ...c, programme: { ...back, slug, notes } }, regles).map((a) => a.key),
    ).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.join()).not.toContain("secret");
  });

  test("« C'est voulu » : l'avis passe de l'autre côté, une clé inconnue est ignorée", () => {
    const all = planAlerts(c, regles);
    const { open, meant } = splitAlerts(all, [all[0]!.key, "vieille:s9"]);
    expect(meant).toEqual([all[0]]);
    expect(open).toEqual(all.slice(1));
  });

  test("le même avis sur plusieurs semaines : un seul point, toutes ses clés", () => {
    const suite = groupAlerts(of("suite", c));
    expect(suite).toHaveLength(1);
    expect(suite[0]).toMatchObject({
      title: "Jambes : lundi et mardi de suite",
      keys: ["suite:jambes:mar:s1", "suite:jambes:mar:s2", "suite:jambes:mar:s3"],
      weeks: [1, 2, 3],
      fixes: [],
    });
    expect(suite[0]!.cells).toHaveLength(6);
  });
});
