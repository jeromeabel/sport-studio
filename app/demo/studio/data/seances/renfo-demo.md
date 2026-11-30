---
title: Renfo démo
type: renfo
phases:
  - title: Échauffement
    steps:
      - { id: marche, label: Marche sur place, detail: 1 minute, dose: { duration: 60 } }
  - title: Corps
    steps:
      - id: planche
        slug: planche
        label: Planche
        detail: "2 × 30 s, repos 60 s"
        dose: { sets: 2, hold: 30, rest: 60 }
      - id: pont
        slug: pont-fessier
        label: Pont fessier
        detail: "2 × 12, repos 60 s"
        dose: { sets: 2, reps: 12, rest: 60 }
      - id: gainage
        slug: gainage-lateral
        label: Gainage latéral
        detail: 1 × 20 s par côté
        dose: { sets: 1, hold: 20, side: true }
        status: caution
  - title: Retour au calme
    steps:
      - { id: etirement, label: Étirement des ischios, detail: "30 s par jambe, sans forcer" }
---
Séance de démonstration.
