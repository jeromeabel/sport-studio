---
name: Démo
start: 2026-11-30
weeks: 4
goal: Régularité
cles: [poids-demo, planche, orteils]
rules:
  - { title: Séries, items: [Finir avec 1 à 2 répétitions en réserve] }
tests:
  - { week: 1, day: mer, repere: appui-lateral }
  - { week: 2, day: mer, repere: marche-rapide }
  - { week: 3, day: mer, repere: marche-rapide }
  - { week: 3, day: jeu, repere: orteils }
blocks:
  - weeks: 2
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      mer: { items: [{ activity: marche, label: Marche, main: true, minutes: [25, 30] }] }
      jeu: { items: [{ seance: renfo-demo, main: true }, { seance: pause-bureau }] }
      sam: { items: [{ seance: circuit-demo-long, main: true }] }
  - weeks: 1
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      mer: { items: [{ activity: marche, label: Marche, main: true, minutes: [30, 35] }] }
      jeu: { items: [{ seance: renfo-demo, main: true }] }
    changes:
      - { seance: renfo-demo, step: planche, dose: { sets: 2, hold: 40, rest: 60 } }
  - weeks: 1
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      mer: { items: [{ activity: marche, label: Marche, main: true, minutes: [35, 40] }] }
      jeu: { items: [{ seance: renfo-demo, main: true }] }
      sam: { items: [{ seance: bilan-demo, main: true }] }
    changes:
      - { seance: renfo-demo, step: pont, dose: { sets: 3, reps: 12, rest: 60 } }
---
