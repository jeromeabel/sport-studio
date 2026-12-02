import type { Bundle } from "../../domain/bundle";
import type { Dose } from "../../domain/schema";

type Programme = NonNullable<Bundle["programme"]>;

export const base: Dose = { sets: 3, reps: 10, rest: 60 };
const changed: Dose = { sets: 3, reps: 12, rest: 60 };

const week = (n: number): Programme["schedule"][number] => ({
  week: n,
  block: n <= 2 ? 1 : 2,
  days: {
    lun: { items: [{ seance: "renfo", main: true }] },
    mer: { items: [{ activity: "marche", label: "Marche" }, { seance: "bureau" }] },
    jeu: { items: [{ seance: "mobi" }] },
    ven: { items: [{ seance: "renfo" }] },
    sam: {
      items: [
        { seance: "mobi", main: true },
        { activity: "velo", label: "Vélo" },
      ],
    },
    dim: { items: [{ seance: "bureau" }] },
  },
  doses: { renfo: { pompes: n <= 2 ? base : changed, gainage: { hold: 30 } } },
  changed: n === 3 ? [{ seance: "renfo", step: "pompes" }] : [],
});

export const programme: Programme = {
  slug: "p",
  name: "P",
  start: "2026-11-23",
  weeks: 4,
  goal: "g",
  rules: [],
  schedule: [1, 2, 3, 4].map(week),
};

export const printBundle: Bundle = {
  manifest: { format: 1, compiledAt: "2026-11-01T08:00:00.000Z" },
  exos: [
    {
      slug: "pompe",
      name: "Pompe",
      type: "renfo",
      zones: [],
      equipment: [],
      cues: [],
      postures: [{ image: "postures/pompe.png", label: "haut" }],
    },
  ],
  seances: [
    {
      slug: "bureau",
      title: "Bureau",
      quick: true,
      phases: [
        { title: "Pause", steps: [{ id: "etire-nuque", label: "Nuque", detail: "5 tours" }] },
      ],
    },
    {
      slug: "renfo",
      title: "Renfo",
      phases: [
        {
          title: "Corps",
          subtitle: "sous-titre",
          steps: [
            {
              id: "pompes",
              slug: "pompe",
              label: "Pompes",
              detail: "3 × 10 pompes",
              dose: base,
              days: ["lun"],
            },
            {
              id: "gainage",
              slug: "inconnu",
              label: "Gainage",
              dose: { hold: 30 },
              status: "caution",
            },
            { id: "squat", label: "Squat", detail: "10 squats", days: ["lun"] },
            { id: "pause-1", label: "Pausée", status: "paused" },
          ],
        },
        { title: "Vide", steps: [{ id: "pause-2", label: "Pausée 2", status: "paused" }] },
      ],
    },
    {
      slug: "mobi",
      title: "Mobilité",
      type: "mobilite",
      phases: [
        {
          title: "Mouvements",
          steps: [{ id: "chat", label: "Chat", detail: "8 tours", days: ["sam"] }],
        },
      ],
    },
  ],
  programme,
  conseils: [],
};
