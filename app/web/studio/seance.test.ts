import { describe, expect, test } from "vitest";
import type { Programme, Seance } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import {
  libraryGroups,
  seanceSummary,
  programmesUsing,
  sameSeanceForm,
  seanceChanges,
  seancePayload,
  seanceSlugError,
  splitFieldErrors,
  variantBases,
  variantsOf,
  type SeanceForm,
} from "./seance";

const form = (): SeanceForm => ({
  title: "Renfo",
  quick: false,
  daily: false,
  light: false,
  body: "Intention.",
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "a1b2", slug: "planche", label: "Planche", dose: { sets: 2, hold: 30 } },
        { id: "c3d4", label: "Marche", days: ["lun", "jeu"] },
      ],
    },
  ],
});

const programme = (slug: string, days: Programme["blocks"][number]["days"]): Programme =>
  ({
    slug,
    name: slug,
    start: "2026-11-30",
    weeks: 1,
    goal: "",
    rules: [],
    notes: "",
    blocks: [{ weeks: 1, days, changes: [] }],
  }) as unknown as Programme;

describe("seancePayload", () => {
  test("vides retirés : quick faux, sous-titre, détail et jours vides", () => {
    const f = form();
    f.phases[0].subtitle = "";
    f.phases[0].steps[1].detail = "";
    f.phases[0].steps[1].days = [];
    expect(seancePayload(f)).toEqual({
      data: {
        title: "Renfo",
        phases: [
          {
            title: "Corps",
            steps: [
              { id: "a1b2", slug: "planche", label: "Planche", dose: { sets: 2, hold: 30 } },
              { id: "c3d4", label: "Marche" },
            ],
          },
        ],
      },
      body: "Intention.",
    });
  });

  test("quick vrai et jours conservés dans l'ordre L→D", () => {
    const f = form();
    f.quick = true;
    f.phases[0].steps[1].days = ["jeu", "lun"];
    const { data } = seancePayload(f);
    expect(data.quick).toBe(true);
    expect(data.phases[0].steps[1].days).toEqual(["lun", "jeu"]);
  });

  test("une étape qui vise un test garde repere", () => {
    const f = form();
    f.phases[0].steps[1] = { id: "c3d4", label: "Test", repere: "planche-test" };
    expect(seancePayload(f).data.phases[0].steps[1]).toEqual({
      id: "c3d4",
      label: "Test",
      repere: "planche-test",
    });
  });

  test("type et variantOf écrits, absents si vides ou indéfinis", () => {
    expect("type" in seancePayload(form()).data).toBe(false);
    expect("variantOf" in seancePayload(form()).data).toBe(false);
    const { data } = seancePayload({ ...form(), type: "renfo", variantOf: "renfo-base" });
    expect(data.type).toBe("renfo");
    expect(data.variantOf).toBe("renfo-base");
    const cleared = seancePayload({ ...form(), type: undefined, variantOf: undefined }).data;
    expect("type" in cleared).toBe(false);
    expect("variantOf" in cleared).toBe(false);
  });

  test("light vrai écrit, faux absent", () => {
    const f = form();
    expect("light" in seancePayload(f).data).toBe(false);
    f.light = true;
    expect(seancePayload(f).data.light).toBe(true);
  });
});

test("références écrites, absentes si vides, et comparées", () => {
  const refs = [{ titre: "Page", url: "https://exemple.org/p" }];
  expect(seancePayload({ ...form(), refs }).data.refs).toEqual(refs);
  expect("refs" in seancePayload({ ...form(), refs: [] }).data).toBe(false);
  expect(sameSeanceForm(form(), { ...form(), refs })).toBe(false);
  expect(sameSeanceForm(form(), { ...form(), refs: [] })).toBe(true);
});

test("seancePayload garde daily", () => {
  const f = form();
  f.daily = true;
  expect(seancePayload(f).data.daily).toBe(true);
});

test("daily absent quand faux", () => {
  expect("daily" in seancePayload(form()).data).toBe(false);
});

describe("sameSeanceForm", () => {
  test("deux formulaires qui ne diffèrent que par daily ne sont pas égaux", () => {
    expect(sameSeanceForm(form(), { ...form(), daily: true })).toBe(false);
  });

  test("dose comparée champ par champ, pas par ordre des clés", () => {
    const a = form();
    const b = form();
    b.phases[0].steps[0].dose = { hold: 30, sets: 2 };
    expect(sameSeanceForm(a, b)).toBe(true);
  });

  test("toute différence compte : détail, statut, ordre des étapes", () => {
    const b = form();
    b.phases[0].steps[0].detail = "2 × 30 s";
    expect(sameSeanceForm(form(), b)).toBe(false);
    const c = form();
    c.phases[0].steps[0].status = "caution";
    expect(sameSeanceForm(form(), c)).toBe(false);
    const d = form();
    d.phases[0].steps.reverse();
    expect(sameSeanceForm(form(), d)).toBe(false);
  });

  test("type et variantOf comparés", () => {
    expect(sameSeanceForm(form(), { ...form(), type: "renfo" })).toBe(false);
    expect(sameSeanceForm(form(), { ...form(), variantOf: "x" })).toBe(false);
    expect(sameSeanceForm({ ...form(), type: "souplesse" }, { ...form(), type: "souplesse" })).toBe(
      true,
    );
  });

  test("vides équivalents à absents", () => {
    const b = form();
    b.phases[0].steps[1].detail = "";
    b.phases[0].subtitle = "";
    expect(sameSeanceForm(form(), b)).toBe(true);
  });
});

describe("splitFieldErrors", () => {
  test("erreurs rangées par étape (id), par phase, ou ailleurs", () => {
    const r = splitFieldErrors(
      {
        "phases.0.steps.1.label": "texte attendu",
        "phases.0.title": "texte attendu",
        title: "texte attendu",
      },
      form().phases,
    );
    expect(r.steps).toEqual({ c3d4: { label: "texte attendu" } });
    expect(r.phases).toEqual({ 0: ["title : texte attendu"] });
    expect(r.other).toEqual([["title", "texte attendu"]]);
  });
});

describe("programmesUsing", () => {
  test("programmes qui placent la séance un jour", () => {
    const studio: Studio = {
      exercises: [],
      seances: [] as Seance[],
      conseils: [],
      programmes: [
        programme("automne", { lun: { items: [{ seance: "renfo", main: true }] } }),
        programme("hiver", { mar: { items: [{ activity: "marche", label: "Marche" }] } }),
      ],
    };
    expect(programmesUsing(studio, "renfo")).toEqual(["automne"]);
    expect(programmesUsing(studio, "bureau")).toEqual([]);
  });
});

describe("seanceSlugError", () => {
  test("format, puis slug déjà pris", () => {
    expect(seanceSlugError("Renfo", [])).toMatch(/a-z/);
    expect(seanceSlugError("", [])).toMatch(/a-z/);
    expect(seanceSlugError("renfo", ["renfo"])).toMatch(/existe déjà/);
    expect(seanceSlugError("renfo", [])).toBeNull();
  });
});

describe("libraryGroups", () => {
  const seance = (slug: string, over: Partial<Seance> = {}): Seance =>
    ({
      slug,
      title: slug.toUpperCase(),
      notes: "",
      phases: [{ title: "Corps", steps: [{ id: "a", label: "A" }] }],
      ...over,
    }) as Seance;
  const programme = (seances: string[]): Programme =>
    ({
      slug: "prog",
      name: "Prog",
      start: "2026-01-05",
      weeks: 1,
      goal: "",
      rules: [],
      blocks: [
        {
          weeks: 1,
          days: { lun: { items: seances.map((s) => ({ seance: s, main: true })) } },
          changes: [],
        },
      ],
    }) as unknown as Programme;
  const studio = (seances: Seance[], placed: string[] = []): Studio => ({
    exercises: [],
    conseils: [],
    programmes: placed.length ? [programme(placed)] : [],
    seances,
  });

  test("version courte rangée sous sa base, pas à sa place propre", () => {
    const two = [
      {
        title: "Corps",
        steps: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ],
      },
    ] as Seance["phases"];
    const groups = libraryGroups(
      studio(
        [
          seance("base", { type: "renfo", title: "Base" }),
          seance("court", { variantOf: "base", title: "Court", phases: two }),
        ],
        ["base", "court"],
      ),
    );
    expect(groups).toEqual([
      {
        title: "Dans le programme",
        items: [
          {
            slug: "base",
            title: "Base",
            sub: "Renfo · 1 exercice",
            variants: [{ slug: "court", title: "Court", sub: "Version courte · 2 exercices" }],
          },
        ],
      },
    ]);
  });

  test("accès rapide avant le programme ; les autres ; groupes vides absents", () => {
    const groups = libraryGroups(
      studio(
        [
          seance("bureau", { quick: true, type: "bureau", title: "Bureau" }),
          seance("libre", { title: "Libre" }),
        ],
        ["bureau"],
      ),
    );
    expect(groups.map((g) => g.title)).toEqual(["Accès rapide", "Autres"]);
    expect(groups[0]!.items[0]).toMatchObject({ slug: "bureau", sub: "Pause · 1 exercice" });
    expect(groups[1]!.items[0]).toMatchObject({ slug: "libre", sub: "1 exercice" });
  });

  test("version courte dont la base manque : à sa place", () => {
    const groups = libraryGroups(studio([seance("court", { variantOf: "absente" })]));
    expect(groups).toEqual([
      { title: "Autres", items: [expect.objectContaining({ slug: "court", variants: [] })] },
    ]);
  });

  test("chaîne de versions courtes ou cycle : aucune séance ne disparaît", () => {
    const slugsOf = (g: ReturnType<typeof libraryGroups>) =>
      g.flatMap((x) => x.items.flatMap((i) => [i.slug, ...i.variants.map((v) => v.slug)])).sort();
    const chain = libraryGroups(
      studio([seance("a"), seance("b", { variantOf: "a" }), seance("c", { variantOf: "b" })]),
    );
    expect(slugsOf(chain)).toEqual(["a", "b", "c"]);
    const cycle = libraryGroups(
      studio([seance("x", { variantOf: "y" }), seance("y", { variantOf: "x" })]),
    );
    expect(slugsOf(cycle)).toEqual(["x", "y"]);
  });
});

describe("seanceSummary", () => {
  test("type · phases · exercices", () => {
    const s = {
      type: "renfo",
      phases: [
        { title: "A", steps: [{ id: "a", label: "A" }] },
        {
          title: "B",
          steps: [
            { id: "b", label: "B" },
            { id: "c", label: "C" },
          ],
        },
      ],
    } as Seance;
    expect(seanceSummary(s)).toBe("Renfo · 2 phases · 3 exercices");
    expect(seanceSummary({ ...s, type: undefined, phases: [s.phases[0]!] })).toBe(
      "1 phase · 1 exercice",
    );
  });
});

describe("variantBases / variantsOf", () => {
  const seance = (slug: string, title: string, variantOf?: string): Seance =>
    ({ slug, title, notes: "", phases: [], ...(variantOf ? { variantOf } : {}) }) as Seance;
  const studio: Studio = {
    exercises: [],
    conseils: [],
    programmes: [],
    seances: [
      seance("zen", "Zen du soir"),
      seance("a", "Renfo A"),
      seance("a-court", "Renfo A court", "a"),
      seance("bureau", "Bureau"),
      seance("a-mini", "Renfo A mini", "a"),
    ],
  };

  test("bases : ni elle-même, ni une version courte ; triées par titre", () => {
    expect(variantBases(studio, "a")).toEqual([
      { slug: "bureau", title: "Bureau" },
      { slug: "zen", title: "Zen du soir" },
    ]);
    expect(variantBases(studio, "a-court").map((b) => b.slug)).toEqual(["bureau", "a", "zen"]);
  });

  test("création (slug nul) : toutes les séances sans variantOf", () => {
    expect(variantBases(studio, null).map((b) => b.slug)).toEqual(["bureau", "a", "zen"]);
  });

  test("versions courtes d'une séance", () => {
    expect(variantsOf(studio, "a")).toEqual(["a-court", "a-mini"]);
    expect(variantsOf(studio, "zen")).toEqual([]);
  });
});

describe("seanceChanges", () => {
  test("un changement de daily est listé", () => {
    expect(seanceChanges(form(), { ...form(), daily: true }, studio)).toEqual([
      "Petits plus : non → oui",
    ]);
  });

  const withMarche = (duration: number): SeanceForm => ({
    ...form(),
    phases: [
      {
        title: "Échauffement",
        steps: [{ id: "m", label: "Marche sur place", dose: { duration } }],
      },
    ],
  });
  const studio = { exercises: [], seances: [], programmes: [], conseils: [] } as Studio;
  test("durée 1 → 2 min", () => {
    expect(seanceChanges(withMarche(60), withMarche(120), studio)).toEqual([
      "Marche sur place : durée 1 → 2 min",
    ]);
  });
  test("formulaires égaux → aucune ligne", () => {
    expect(seanceChanges(form(), form(), studio)).toEqual([]);
  });
  test("nom et étape ajoutée", () => {
    const after = { ...withMarche(60), title: "Autre" };
    expect(
      seanceChanges(
        { ...withMarche(60), phases: [{ title: "Échauffement", steps: [] }] },
        after,
        studio,
      ),
    ).toEqual(["Nom : Renfo → Autre", "Étape ajoutée : Marche sur place"]);
  });
});

describe("phase en tours", () => {
  test("gardée à l'enregistrement, et dite dans les changements", () => {
    const f = form();
    f.phases[0]!.rounds = { count: 6, between: 15, rest: 60 };
    expect(seancePayload(f).data.phases[0]!.rounds).toEqual({ count: 6, between: 15, rest: 60 });
    expect(sameSeanceForm(form(), f)).toBe(false);
  });
});
