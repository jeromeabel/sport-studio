import { describe, expect, it } from "vitest";
import {
  catalogueFaults,
  exerciseFaults,
  labelFaults,
  labelsToReview,
  sameNameFaults,
} from "./exercise-check.ts";
import { ExerciseFrontmatter, SeanceFrontmatter, type Exercise, type Seance } from "./schema.ts";

const CUES = [
  "Départ : debout, pieds écartés",
  "Pieds : à plat",
  "Dos : droit",
  "Geste : plier les genoux, puis remonter",
];

function exo(over: Record<string, unknown> = {}, cues: string[] = CUES): Exercise {
  const { slug = "saut-grenouille", ...rest } = over;
  return {
    ...ExerciseFrontmatter.parse({
      name: "Saut de grenouille",
      type: "mobilite",
      private: false,
      ...rest,
    }),
    slug: slug as string,
    cues,
    notes: "",
  };
}

function seance(...steps: Record<string, unknown>[]): Seance {
  return {
    ...SeanceFrontmatter.parse({
      title: "Séance inventée",
      type: "mobilite",
      phases: [{ title: "Corps", steps: steps.map((s, i) => ({ id: `etape-${i}`, ...s })) }],
    }),
    slug: "inventee",
    notes: "",
  };
}

describe("exerciseFaults", () => {
  it("note conforme : aucun défaut", () => {
    expect(exerciseFaults(exo())).toEqual([]);
  });

  it.each([
    ["Grenouille — sautée", "—"],
    ["Grenouille ②", "②"],
    ["Grenouille (au sol)", "("],
    ["Grenouille / crapaud", "/"],
    ["Grenouille actif", "actif"],
    ["Étirements Actives", "Actives"],
    ["Grenouille passive", "passive"],
    ["Étirements passifs", "passifs"],
  ])("nom refusé : %s", (name, found) => {
    expect(exerciseFaults(exo({ name }))).toEqual([`nom : « ${found} » à retirer`]);
  });

  it.each(["Hanche 90/90", "Grenouille réactive", "Grenouille inactive"])(
    "nom accepté : %s",
    (name) => {
      expect(exerciseFaults(exo({ name }))).toEqual([]);
    },
  );

  it("consigne sans mot du cadre", () => {
    expect(exerciseFaults(exo({}, [...CUES, "respirer"]))).toEqual([
      "consigne hors du cadre : « respirer »",
    ]);
  });

  it("ancienne note, aucun mot du cadre : un seul défaut", () => {
    expect(exerciseFaults(exo({}, ["Debout", "plier les genoux", "respirer"]))).toEqual([
      "consignes à reprendre : aucun des neuf mots du cadre",
    ]);
  });

  it("consignes dans le mauvais ordre", () => {
    const [a, b, c, d] = CUES as [string, string, string, string];
    expect(exerciseFaults(exo({}, [a, c, b, d]))).toEqual(["consignes : ordre du cadre à suivre"]);
  });

  it("mot répété, sans parler d'ordre", () => {
    const [a, b, c, d] = CUES as [string, string, string, string];
    expect(exerciseFaults(exo({}, [a, b, c, "Dos : long", d]))).toEqual([
      "consignes : « Dos » répété",
    ]);
  });

  it("moins de 4 lignes", () => {
    expect(exerciseFaults(exo({}, [CUES[0]!, CUES[2]!, CUES[3]!]))).toEqual([
      "consignes : 3 lignes, 4 à 7 attendues",
    ]);
  });

  it("plus de 7 lignes", () => {
    const cues = ["Départ", "Pieds", "Jambes", "Hanches", "Dos", "Bras", "Regard", "Geste"].map(
      (w) => `${w} : texte`,
    );
    expect(exerciseFaults(exo({}, cues))).toEqual(["consignes : 8 lignes, 4 à 7 attendues"]);
  });

  it.each(["Départ", "Geste"])("%s absent", (word) => {
    const cues = ["Départ", "Pieds", "Dos", "Bras", "Geste"]
      .filter((w) => w !== word)
      .map((w) => `${w} : texte`);
    expect(exerciseFaults(exo({}, cues))).toEqual([`consignes : « ${word} » absent`]);
  });

  describe("tenue", () => {
    const geste = (text: string) => [...CUES.slice(0, 3), `Geste : ${text}`];
    const fault = "geste : dire de tenir, de rester ou de continuer jusqu'à la fin du temps";

    it("dose tenue, Geste qui ne le dit pas", () => {
      expect(exerciseFaults(exo({ dose: { hold: 30 } }))).toEqual([fault]);
    });

    it.each([
      "plier et tenir",
      "rester en bas",
      "plier, remonter, jusqu'à la fin du temps",
      "plier, remonter, jusqu’à la fin du temps",
    ])("Geste accepté : %s", (text) => {
      expect(exerciseFaults(exo({ dose: { hold: 30 } }, geste(text)))).toEqual([]);
    });

    it("« soutenir » n'est pas « tenir »", () => {
      expect(exerciseFaults(exo({ dose: { hold: 30 } }, geste("soutenir la tête")))).toEqual([
        fault,
      ]);
    });

    it("répétitions tenues : rien d'exigé", () => {
      expect(exerciseFaults(exo({ dose: { reps: 5, hold: 3 } }))).toEqual([]);
    });
  });

  it("renfo sans geste", () => {
    expect(exerciseFaults(exo({ type: "renfo", zones: ["cuisses"] }))).toEqual(["geste absent"]);
  });

  it("renfo des mains sans geste : accepté", () => {
    expect(exerciseFaults(exo({ type: "renfo", zones: ["mains", "avant-bras"] }))).toEqual([]);
  });
});

describe("sameNameFaults", () => {
  it("deux noms identiques, casse et accents ignorés", () => {
    const list = [
      exo({ slug: "a", name: "Élan arrière" }),
      exo({ slug: "b", name: "elan Arriere" }),
      exo({ slug: "c", name: "Élan avant" }),
    ];
    expect(sameNameFaults(list)).toEqual(["a, b : même nom « Élan arrière »"]);
  });
});

describe("labelFaults", () => {
  const list = [exo({ slug: "a", name: "Crapaud" }), exo({ slug: "b", name: "Têtard" })];

  it("libellés conformes", () => {
    const s = seance({ slug: "a", label: "Crapaud" }, { slug: "b", label: "Têtard" });
    expect(labelFaults([s], list)).toEqual([]);
  });

  it("même règle que les noms", () => {
    expect(labelFaults([seance({ slug: "a", label: "Crapaud — actif" })], list)).toEqual([
      "inventee#etape-0 : libellé : « — » à retirer",
      "inventee#etape-0 : libellé : « actif » à retirer",
    ]);
  });

  it("un même libellé pour deux exercices", () => {
    const s = seance({ slug: "a", label: "Saut" }, { slug: "b", label: "saut" });
    expect(labelFaults([s], list)).toEqual(["a, b : même libellé « Saut »"]);
  });

  it("le même exercice cité deux fois garde son libellé", () => {
    const s = seance({ slug: "a", label: "Saut" }, { slug: "a", label: "Saut" });
    expect(labelFaults([s], list)).toEqual([]);
  });

  it("étape en texte seul : ignorée", () => {
    expect(labelFaults([seance({ label: "Marche (dehors)" })], list)).toEqual([]);
  });
});

describe("labelsToReview", () => {
  const list = [exo({ slug: "a", name: "Crapaud" })];

  it("libellé différent du nom : à vérifier, sans être un défaut", () => {
    const s = seance({ slug: "a", label: "Saut" }, { slug: "a", label: "Crapaud" });
    expect(labelsToReview([s], list)).toEqual([
      "inventee#etape-0 : libellé « Saut », nom « Crapaud »",
    ]);
    expect(catalogueFaults({ exercises: list, seances: [s] }).lines).toEqual([]);
  });

  it("étape en texte seul ou slug inconnu : ignorée", () => {
    const s = seance({ label: "Marche" }, { slug: "z", label: "Autre" });
    expect(labelsToReview([s], list)).toEqual([]);
  });
});

describe("catalogueFaults", () => {
  it("défauts préfixés par le slug, exercices à reprendre comptés une fois", () => {
    const exercises = [
      exo({ slug: "a", name: "Crapaud (sol)" }, CUES.slice(0, 3)),
      exo({ slug: "b", name: "Têtard" }),
    ];
    const seances = [seance({ slug: "b", label: "Têtard actif" })];
    expect(catalogueFaults({ exercises, seances })).toEqual({
      lines: [
        "a : nom : « ( » à retirer",
        "a : consignes : 3 lignes, 4 à 7 attendues",
        "a : consignes : « Geste » absent",
        "inventee#etape-0 : libellé : « actif » à retirer",
      ],
      exercises: 1,
    });
  });
});
