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
    doses: {},
    changed: [],
  })),
};

/** Bundle générique valide, partagé par les tests ; les tâches suivantes l'étendent. */
export const bundleFixture: Bundle = {
  manifest: { format: 1, compiledAt: "2026-11-01T08:00:00.000Z" },
  exos: [],
  seances: [{ slug: "renfo", title: "Renfo", phases: [] }],
  programme: programmeFixture,
  conseils: [],
};
