import type { Bundle } from "../../domain/bundle";

type Programme = NonNullable<Bundle["programme"]>;
type Exo = Bundle["exos"][number];

/** Exercice générique sans dose ni posture. */
const exo = (slug: string, name: string, type: Exo["type"], extra: Partial<Exo> = {}): Exo => ({
  slug,
  name,
  type,
  zones: [],
  equipment: [],
  cues: [],
  postures: [],
  ...extra,
});

/** Doses de base de `mixte`, identiques chaque semaine. */
const mixteDoses = {
  echauffe: { duration: 120 },
  pompes: { sets: 3, reps: 10, rest: 60 },
  inclinees: { sets: 2, reps: 8 },
  tirage: { sets: 2, reps: 12 },
  etire: { hold: 30, side: true },
};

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
      mixte: mixteDoses,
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
    exo("etirement", "Étirement debout", "souplesse"),
    exo("elastique-tirage", "Tirage à l'élastique", "renfo", { equipment: ["elastique"] }),
    exo("elastique-ecarte", "Écarté à l'élastique", "renfo", { equipment: ["elastique"] }),
    exo("chaise-murale", "Chaise contre le mur", "renfo", {
      equipment: ["mur"],
      place: "interieur",
    }),
    exo("corde", "Corde à sauter", "renfo", { equipment: ["corde-a-sauter"], place: "exterieur" }),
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
    {
      slug: "mixte",
      title: "Mixte",
      phases: [
        {
          title: "Échauffement",
          steps: [{ id: "echauffe", label: "Marche sur place", dose: mixteDoses.echauffe }],
        },
        {
          title: "Corps",
          steps: [
            { id: "pompes", slug: "pompe", label: "Pompes", dose: mixteDoses.pompes },
            {
              id: "inclinees",
              slug: "pompe",
              label: "Pompes inclinées",
              dose: mixteDoses.inclinees,
              status: "paused",
            },
            {
              id: "tirage",
              slug: "elastique-tirage",
              label: "Tirage",
              dose: mixteDoses.tirage,
              days: ["mar"],
            },
          ],
        },
        {
          title: "Retour au calme",
          steps: [
            {
              id: "etire",
              slug: "etirement",
              label: "Étirement",
              dose: mixteDoses.etire,
              days: ["lun", "mar"],
              status: "caution",
            },
          ],
        },
      ],
    },
    {
      slug: "bureau",
      title: "Bureau",
      quick: true,
      phases: [{ title: "Corps", steps: [{ id: "epaules", label: "Épaules" }] }],
    },
    {
      slug: "tout-en-pause",
      title: "Tout en pause",
      phases: [{ title: "Corps", steps: [{ id: "pause-a", label: "Étape A", status: "paused" }] }],
    },
    {
      slug: "materiel",
      title: "Matériel",
      phases: [
        {
          title: "Corps",
          steps: [
            { id: "echauffe", label: "Marche sur place" },
            { id: "tirage", slug: "elastique-tirage", label: "Tirage" },
            { id: "ecarte", slug: "elastique-ecarte", label: "Écarté" },
            { id: "chaise", slug: "chaise-murale", label: "Chaise" },
          ],
        },
      ],
    },
    {
      slug: "dehors",
      title: "Dehors",
      phases: [{ title: "Corps", steps: [{ id: "corde", slug: "corde", label: "Corde" }] }],
    },
  ],
  programme: programmeFixture,
  conseils: [],
};
