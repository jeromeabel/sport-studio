---
title: Circuit en tours
type: renfo
phases:
  - title: Circuit
    rounds: { count: 2, between: 10, rest: 60 }
    steps:
      - { id: tou1, slug: pont-fessier, label: Pont fessier, detail: "30 s", dose: { duration: 30 } }
      - { id: tou2, slug: planche, label: Planche, detail: "20 s", dose: { hold: 20 } }
      - { id: tou3, slug: gainage-lateral, label: Gainage latéral, detail: 15 s par côté, status: caution, dose: { hold: 15, side: true } }
---
Séance de démonstration : une phase en deux tours, qui avance toute seule.
