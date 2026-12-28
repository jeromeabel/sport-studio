---
naissance: "1990-03-10"
taille: 170
quotidien: { valeur: Travail debout, detail: beaucoup de pas }
maintenant: { valeur: Marche et renfo }
poidsVise: "58"
pesees:
  - { date: "2026-10-12", kg: 60.5 }
  - { date: "2026-11-16", kg: 59 }
  - { date: "2026-11-23", kg: 58.5 }
endroits:
  - id: epaule
    titre: Épaule gauche
    points: [{ face: face, x: 137, y: 92 }]
    precision: Inventé pour la démo.
    plan: Bras levés en petite amplitude.
    notes:
      - { du: "2026-06-02", au: "2026-06-12", texte: gêne en portant un sac }
      - { du: "2026-09-14", texte: ça tire le soir, intensite: 5 }
      - { du: "2026-10-05", tendance: mieux, intensite: 3 }
      - { du: "2026-10-26", tendance: pareil, intensite: 3 }
      - { du: "2026-11-20", texte: ça tire quand je lève le bras, tendance: mieux, intensite: 2 }
  - id: mollets
    titre: Mollets
    points: [{ face: dos, x: 81, y: 335 }, { face: dos, x: 119, y: 335 }]
    plan: Marche seulement.
rendezvous:
  titre: Kiné
  date: "2026-12-10"
  apporter: [Le carnet de séances]
  demander: [Quels gestes garder ?, Quand reprendre la course ?]
avis:
  - id: medecin
    titre: Consultation
    qui: Médecin
    date: 12 novembre 2026
    endroits: [epaule, mollets]
    extraits: [marcher tous les jours]
    texte: |-
      Avis inventé pour la démo.
      - marcher tous les jours
      - revenir si besoin
  - id: kine
    titre: Premier bilan
    qui: Kiné
    date: Mars 2025
    endroits: [epaule]
    extraits: [petite amplitude au début]
    texte: petite amplitude au début
historique:
  lignes:
    - { id: marche, famille: activite, nom: Marche }
    - { id: velo, famille: activite, nom: Vélo }
    - { id: epaule, famille: gene, nom: Épaule gauche, endroit: epaule }
    - { id: mollets, famille: gene, nom: Mollets, endroit: mollets }
    - { id: soins, famille: soin, nom: "Rendez-vous, examens" }
  moments:
    - { texte: Vélo, quand: Toute l'année, du: 2024-01, au: 2024-12, sorte: fait, lignes: [velo] }
    - { texte: Vélo le dimanche, quand: Janv. à mars, du: 2025-01, au: 2025-03, sorte: partie, lignes: [velo] }
    - { texte: Épaule gauche, quand: Mars, du: 2025-03, au: 2025-03, sorte: gene, lignes: [epaule] }
    - { texte: Kiné, quand: 4 et 18 mars, du: 2025-03, au: 2025-03, sorte: soin, lignes: [soins], avis: kine, nombre: 2 }
    - { texte: Vélo arrêté, quand: Avril, du: 2025-04, au: 2025-04, sorte: arret, lignes: [velo] }
    - { texte: Podologue, quand: Mois non noté, du: 2025-07, au: 2025-09, sorte: soin-sans-mois, lignes: [soins] }
    - { texte: Marche, quand: Mai à nov., du: 2026-05, au: 2026-11, sorte: fait, lignes: [marche] }
    - { texte: Mollets, quand: Août, du: 2026-08, au: 2026-08, sorte: gene, lignes: [mollets] }
    - { texte: Vélo repris puis arrêté, quand: Octobre, du: 2026-10, au: 2026-10, sorte: suspendu, lignes: [velo] }
    - { texte: Épaule gauche, quand: 20 novembre, du: 2026-11, au: 2026-11, sorte: gene, lignes: [epaule] }
    - { texte: Médecin, quand: 12 novembre, du: 2026-11, au: 2026-11, sorte: soin, lignes: [soins], avis: medecin }
---
Fiche inventée pour la démo.
