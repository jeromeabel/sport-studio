import { describe, expect, test } from "vitest";
import type { Exercise } from "../../domain/schema";
import {
  checkedSummary,
  exerciseChanges,
  filterExercises,
  missingImage,
  type ExerciseForm,
} from "./exercise";

const form = (over: Partial<ExerciseForm> = {}): ExerciseForm => ({
  name: "Planche",
  slug: "planche",
  type: "renfo",
  zones: ["abdominaux"],
  movement: "",
  principal: [],
  aide: [],
  joints: [],
  equipment: ["matelas"],
  needs: [],
  place: "",
  dose: { sets: 3, hold: 30 },
  doseNote: "",
  postures: [{ image: "planche.png", label: "Position tenue", url: "/x/planche.png" }],
  cues: ["Corps aligné"],
  gaps: [],
  notes: "",
  refs: [],
  private: false,
  ...over,
});

describe("exerciseChanges", () => {
  test("rien de changé : aucune ligne", () => {
    expect(exerciseChanges(form(), form())).toEqual([]);
  });

  test("références ajoutées : une ligne", () => {
    const refs = [{ titre: "Page", url: "https://exemple.org/p" }];
    expect(exerciseChanges(form(), form({ refs }))).toEqual(["références modifiées"]);
    expect(exerciseChanges(form({ refs }), form({ refs: [{ ...refs[0]! }] }))).toEqual([]);
  });

  test("nom, type, partage et lieu : « A → B »", () => {
    expect(
      exerciseChanges(
        form(),
        form({ name: "Planche haute", type: "mobilite", private: true, place: "interieur" }),
      ),
    ).toEqual([
      "Nom : Planche → Planche haute",
      "Type : Renfo → Mobilité",
      "Partage : public → privé",
      "Lieu : indifférent → en intérieur",
    ]);
  });

  test("consigne ajoutée, retirée, modifiée ; lignes vides ignorées", () => {
    expect(exerciseChanges(form(), form({ cues: ["Corps aligné", "Souffler", " "] }))).toEqual([
      "consigne ajoutée",
    ]);
    expect(exerciseChanges(form(), form({ cues: [] }))).toEqual(["consigne retirée"]);
    expect(exerciseChanges(form(), form({ cues: ["Dos plat"] }))).toEqual(["consignes modifiées"]);
    expect(exerciseChanges(form({ cues: [] }), form({ cues: ["a", "b"] }))).toEqual([
      "2 consignes ajoutées",
    ]);
  });

  test("écarts de forme modifiés ; lignes vides ignorées", () => {
    expect(exerciseChanges(form(), form({ gaps: ["Dos rond"] }))).toEqual([
      "écarts de forme modifiés",
    ]);
    expect(exerciseChanges(form(), form({ gaps: [" "] }))).toEqual([]);
  });

  test("zones et matériel : listes avant / après", () => {
    expect(
      exerciseChanges(form(), form({ zones: ["abdominaux", "dos", ""], equipment: [] })),
    ).toEqual(["Zones : abdominaux → abdominaux, dos", "Matériel : matelas → aucun"]);
  });

  test("besoins (porte, barre) : avant / après", () => {
    expect(exerciseChanges(form(), form({ needs: ["porte"] }))).toEqual([
      "Il faut : aucun → porte",
    ]);
  });

  test("geste, muscles, articulations : libellés avant / après", () => {
    expect(
      exerciseChanges(
        form({ joints: ["epaules"] }),
        form({ movement: "tronc-face", principal: ["ventre"], aide: ["bras", "epaules"] }),
      ),
    ).toEqual([
      "Geste : aucun → Tronc de face",
      "Muscles principaux : aucun → ventre",
      "Muscles en aide : aucun → épaules, bras",
      "Articulations : épaules → aucun",
    ]);
  });

  test("geste ôté quand le type quitte le renfo", () => {
    expect(
      exerciseChanges(form({ movement: "tirer" }), form({ movement: "tirer", type: "mobilite" })),
    ).toEqual(["Type : Renfo → Mobilité", "Geste : Tirer → aucun"]);
  });

  test("dose : champ par champ ; postures ; textes", () => {
    expect(
      exerciseChanges(
        form(),
        form({
          dose: { sets: 4, hold: 30 },
          doseNote: "au choix",
          notes: "x",
          postures: [{ image: "planche.png", label: "Tenue", url: "/x/planche.png" }],
        }),
      ),
    ).toEqual([
      "Dose : séries 3 → 4",
      "note de dose modifiée",
      "postures modifiées",
      "notes modifiées",
    ]);
    expect(
      exerciseChanges(
        form(),
        form({
          postures: [...form().postures, { image: "b.png", label: "", url: "/b" }],
        }),
      ),
    ).toEqual(["posture ajoutée"]);
  });
});

const exo = (slug: string, over: Partial<Exercise> = {}): Exercise => ({
  slug,
  name: slug,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [{ image: `${slug}.png`, label: slug }],
  private: false,
  cues: [],
  notes: "",
  ...over,
});

describe("filterExercises", () => {
  const all = [
    exo("planche", { name: "Planche", zones: ["abdominaux"] }),
    exo("etirement", { name: "Étirement du dos", type: "souplesse", zones: ["dos"] }),
    exo("pont", { name: "Pont fessier", zones: ["fessiers"], private: true }),
  ];
  const slugs = (q: Parameters<typeof filterExercises>[1]) =>
    filterExercises(all, q).map((e) => e.slug);

  test("texte sans accents ni casse, sur nom, slug et zones", () => {
    expect(slugs({ text: "ETIREM" })).toEqual(["etirement"]);
    expect(slugs({ text: "étirement" })).toEqual(["etirement"]);
    expect(slugs({ text: "fessiers" })).toEqual(["pont"]);
    expect(slugs({ text: "  " })).toEqual(["planche", "etirement", "pont"]);
  });

  test("type, zone, partage", () => {
    expect(slugs({ text: "", type: "souplesse" })).toEqual(["etirement"]);
    expect(slugs({ text: "", zone: "abdominaux" })).toEqual(["planche"]);
    expect(slugs({ text: "", share: "private" })).toEqual(["pont"]);
    expect(slugs({ text: "", share: "public" })).toEqual(["planche", "etirement"]);
  });
});

test("missingImage : erreur « postures.… introuvable » de la note", () => {
  const e = exo("planche");
  expect(
    missingImage(
      ["catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable"],
      e,
    ),
  ).toBe(true);
  expect(
    missingImage(["catalogue/planchette.md : postures.0.image : catalogue/x.png introuvable"], e),
  ).toBe(false);
  expect(missingImage([], e)).toBe(false);
});

test("cases cochées résumées : compte et noms, dans l'ordre de la liste", () => {
  const labels = { a: "Alpha", b: "Bêta", c: "Gamma" };
  expect(checkedSummary(["a", "b", "c"], [], labels)).toBe("aucun");
  expect(checkedSummary(["a", "b", "c"], ["c", "a"], labels)).toBe("2 : Alpha, Gamma");
});
