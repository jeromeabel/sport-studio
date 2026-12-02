---
name: Démo
start: 2026-11-30
weeks: 4
goal: Régularité
rules:
  - { title: Séries, items: [Finir avec 1 à 2 répétitions en réserve] }
blocks:
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      mer: { items: [{ activity: marche, label: Marche 30 min, main: true }] }
      jeu: { items: [{ seance: renfo-demo, main: true }, { seance: pause-bureau }] }
      sam: { items: [{ seance: circuit-demo-long, main: true }] }
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      jeu: { items: [{ seance: renfo-demo, main: true }] }
    changes:
      - { seance: renfo-demo, step: planche, dose: { sets: 2, hold: 40, rest: 60 } }
---
