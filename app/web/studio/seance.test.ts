import { describe, expect, test } from "vitest";
import type { Programme, Seance } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import {
  libraryGroup,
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

describe("sameSeanceForm", () => {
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
    expect(sameSeanceForm({ ...form(), type: "kine" }, { ...form(), type: "kine" })).toBe(true);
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

describe("libraryGroup", () => {
  test("légère d'abord (même placée), puis utilisée, puis hors programme", () => {
    expect(libraryGroup({ light: true }, ["automne"])).toBe("light");
    expect(libraryGroup({}, ["automne"])).toBe("used");
    expect(libraryGroup({ light: false }, [])).toBe("other");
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
