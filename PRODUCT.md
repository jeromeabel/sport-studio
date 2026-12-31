# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Une personne qui fait seule ses séances au poids du corps (renfo, mobilité, souplesse, pauses
bureau, exercices de kiné), au sol, le téléphone posé à côté. Elle prépare et ajuste sa
semaine à l'ordinateur, dans le studio. Une seule utilisatrice ou un seul utilisateur, pas de
compte, pas d'équipe.

## Product Purpose

- Voir ce qu'il y a à faire aujourd'hui, en un regard.
- Noter ce qui a été fait, même si c'est différent du prévu (séance plus courte, autre activité,
  repos), en un ou deux taps, sans question obligatoire, et pouvoir l'annuler.
- Changer de séance facilement.
- Des règles simples, un affichage simple, beau, professionnel, efficace.

Réussite : la séance du jour se lance en un tap ; un écart au prévu se note sans friction ; une
petite séance tenue compte.

## Positioning

Studio personnel hors ligne : la source est en notes Markdown (lisibles dans Obsidian), compilées en
bundle pour le téléphone. Le coach est hors de l'appli (skills Claude Code) : il propose, la
personne décide. Aucune IA, aucun compte, aucun serveur dans l'appli (le studio, sur l'ordinateur, peut parler au Claude Code installé). Progression jamais
automatique.

## Operating Context

- **Téléphone (PWA)** : pendant l'effort, posé au sol, mains occupées. Hors ligne
  d'abord ; la séance ne dépend jamais du réseau. Mode sombre et clair.
- **Studio (ordinateur)** : préparer la semaine, éditer catalogue, séances, programme ; trancher
  les propositions du coach.
- **Impression** : fiches séance et calendrier mensuel en PDF A4 paysage, lisibles en noir et blanc.
- Échange téléphone ↔ ordinateur par USB ou wifi local ; le téléphone ne modifie jamais le
  programme ni le bundle : tout écart vit dans le journal.

## Capabilities and Constraints

- Parcours téléphone : accueil (la semaine, la séance du jour, un seul bouton plein), écran de
  séance avec minuteur, Calendrier (passé et à venir), Progrès (tests, notes).
- Vocabulaire : séance, phase, exercice (« étape » dans le code et les notes), série, répétition,
  tenu, repos, côté, palier, bloc, programme. UI en français.
- Ordre d'une séance : échauffement en mouvement → corps → retour au calme ; jamais réordonné.
- Seules les doses s'ajustent sur le téléphone ; le contenu d'une séance se modifie au studio.
- Dépôt public : aucune donnée personnelle hors de `data/` (gitignoré). Les maquettes et
  démonstrations utilisent des données inventées.

### Garde-fous médicaux (non négociables)

Ni l'appli ni le coach ne sont des soignants.

- Aucun diagnostic, aucune hypothèse sur une cause, aucun conseil de traitement.
- Douleur 0–10 : au-delà de 3, on arrête l'exercice, pas la séance. L'UI propose « Passer »,
  jamais « continuer malgré la douleur ».
- Exercices en pause (`paused`) : masqués ; l'appli ne lève jamais une pause d'elle-même.
- Avertissements `caution` et message « consulter » : toujours affichés.
- Avis de soignant : cité tel quel, daté, jamais reformulé.

## Brand Commitments

- Nom : Sport Studio.
- Ton : des faits, jamais de reproche. Phrases courtes, vocabulaire du sport. Une fête, une seule :
  la fin d'une séance ou un nouveau palier d'un repère (lot 15, demandée par l'utilisateur) — des
  taches d'aquarelle en confettis (demandé le 2026-12-13), une phrase, un ou deux faits, un accord de marimba ; un tap la ferme.
- Refus explicites :
  - demander une raison, une douleur ou une note avant de laisser passer, arrêter ou retirer ;
  - écrire « manqué » ou « raté » ;
  - afficher une série (streak), un badge, un vert de réussite ou un rouge d'échec (les statuts
    de l'appli et la pilule d'état de la carte du jour ont leurs couleurs) ;
  - fêter autre chose (bouton, réglage, semaine pleine), ou fêter avec score ou comparaison ;
  - dire qu'un repère est en retard, ou qu'on a reculé : un palier atteint le reste ;
  - deux boutons pleins sur un même écran.

## Evidence on Hand

- Catalogue public d'exercices : `catalogue/` (notes + postures PNG sur fond transparent, sans
  texte incrusté).
- Données de démonstration : `app/demo/` (pour maquettes et captures, `pnpm captures --demo`).
- Aucune donnée réelle d'utilisation, aucun témoignage : ne pas en inventer.

## Product Principles

1. Un regard suffit : une seule action principale par écran.
2. Régularité avant intensité : une petite séance tenue compte ; un écart se note, il n'est pas
   une faute.
3. La personne décide : rien ne change le programme sans elle ; le coach propose, sourcé.
4. Hors ligne et local : la séance marche sans réseau ; les données santé restent sur l'appareil.
5. Prudence avant tout : les garde-fous médicaux passent devant toute autre règle d'interface.

## Accessibility & Inclusion

- Écran de séance lisible téléphone posé au sol : gros minuteur, contraste fort, cibles tactiles ≥ 48 px.
- Signaux redondants pendant l'effort : vibration et bip en plus de l'affichage ; écran maintenu
  allumé (Wake Lock).
- Aucun sens porté par la couleur seule (impression N&B, pas de vert/rouge de jugement).
