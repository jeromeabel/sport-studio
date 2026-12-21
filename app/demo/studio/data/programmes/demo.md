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
      mer: { items: [{ activity: marche, label: Marche 30 min, main: true }] }
      jeu: { items: [{ seance: renfo-demo, main: true }, { seance: pause-bureau }] }
      sam: { items: [{ seance: circuit-demo-long, main: true }] }
  - weeks: 1
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      jeu: { items: [{ seance: renfo-demo, main: true }] }
    changes:
      - { seance: renfo-demo, step: planche, dose: { sets: 2, hold: 40, rest: 60 } }
  - weeks: 1
    days:
      lun: { items: [{ seance: renfo-demo, main: true }] }
      jeu: { items: [{ seance: renfo-demo, main: true }] }
      sam: { items: [{ seance: bilan-demo, main: true }] }
---
