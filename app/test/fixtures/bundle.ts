import type { Bundle } from "../../domain/bundle";

type Programme = NonNullable<Bundle["programme"]>;

/** Programme générique inventé : 4 semaines depuis le lundi 2026-11-02. */
export const programmeFixture: Programme = {
  slug: "base",
  name: "Programme de base",
  start: "2026-11-02",
  weeks: 4,
  goal: "Régularité",
  rules: [],
  schedule: [1, 2, 3, 4].map((week) => ({
    week,
    block: 1,
    days: {
      lun: { items: [{ seance: "renfo", main: true }] },
      mer: { items: [{ activity: "marche", label: "Marche" }] },
    },
    // `sans-dose` n'a volontairement aucune entrée : la dose d'un exercice n'est jamais un repli.
    doses: {
      renfo: {
        pompes: week === 1 ? { sets: 3, reps: 10, rest: 60 } : { sets: 3, reps: 12, rest: 60 },
      },
    },
    changed: week === 2 ? [{ seance: "renfo", step: "pompes" }] : [],
  })),
};

/** Bundle générique valide, partagé par les tests ; les tâches suivantes l'étendent. */
export const bundleFixture: Bundle = {
  manifest: { format: 1, compiledAt: "2026-11-01T08:00:00.000Z" },
  exos: [
    {
      slug: "pompe",
      name: "Pompe",
      type: "renfo",
      zones: ["haut du corps"],
      equipment: [],
      dose: { sets: 2, reps: 5 },
      cues: ["Corps gainé"],
      postures: [],
    },
  ],
  seances: [
    {
      slug: "renfo",
      title: "Renfo",
      phases: [
        {
          title: "Corps",
          steps: [
            { id: "pompes", slug: "pompe", label: "Pompes", dose: { sets: 3, reps: 10, rest: 60 } },
            { id: "sans-dose", slug: "pompe", label: "Pompes lentes" },
          ],
        },
      ],
    },
  ],
  programme: programmeFixture,
  conseils: [],
};
