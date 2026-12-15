---
name: captures
description: Capturer et relire les écrans de la PWA sport-studio aux formats téléphone (360×640, 412×915) et ordinateur (1440×900), en sombre (clair en option), avec Playwright. Utiliser pour vérifier une UI après un changement, avant une revue, ou quand l'utilisateur demande des captures, une revue visuelle ou une vérification des écrans.
---

# Captures d'écran de l'appli

Outil : `pnpm captures` (`app/cli/captures.ts`). Guide utilisateur : `docs/guide.md` § 4.

## Lancer

| Besoin | Commande |
| --- | --- |
| Écrans avec le vrai bundle, aujourd'hui | `pnpm compile && pnpm captures` |
| Écrans sans données perso, tous les cas du minuteur | `pnpm captures --demo` |
| Le thème clair en plus (seulement si demandé ou si un jeton clair change) | `pnpm captures --demo --clair` |
| Passe rapide, pendant qu'on code : sombre, 360×640 seul | `pnpm captures --demo --rapide` |
| Sauts de mise en page du lecteur et de la saisie : `--sauts` (démo seulement) mesure les zones d'un état à l'autre → `rapport.md` + `sauts.json`, pas de PNG | `pnpm captures --demo --sauts` |
| Un autre jour (séance d'un jour précis) | `pnpm captures --date 2026-12-03T09:00` |
| Le build avec service worker | `pnpm build && pnpm preview` puis `pnpm captures --url http://localhost:4173/sport-studio/` |

Le script démarre lui-même un serveur Vite sauf avec `--url`. Navigateur : Chromium de Playwright
(`pnpm exec playwright install chromium` s'il manque). Une passe complète prend quelques minutes.

## Relire

Sortie : `data/captures/<horodatage>/` (gitignoré).

1. Lire `rapport.md` d'abord : défilement horizontal, cibles < 48 px, erreurs JS, étapes non
   faites (ex. « aucune séance à commencer ce jour-là » → relancer avec `--date` ou `--demo`).
2. Regarder les PNG avec Read. Pour comparer, assembler plusieurs captures en une image (PIL)
   dans le scratchpad plutôt que d'en lire vingt.
3. Critères : texte coupé ou chevauché ; minuteur et bouton principal visibles sans défiler en
   360×640 ; cibles ≥ 48 px ; contraste fort ; avertissement `caution`
   visible ; pas de texte incrusté dans les images ; lisible à 2 m (gros chiffres, une action).
4. Rapporter par écran : format, mode, fichier, défaut, correction proposée.

## Règles

- Les captures du vrai bundle montrent des données perso : elles restent dans `data/`, jamais
  dans un commit, une issue, une PR ou un service tiers. Pour illustrer un défaut ailleurs, refaire
  la capture avec `--demo`.
- Le studio fictif `app/demo/studio/` reste générique (aucun fait du profil). Pour couvrir un
  nouveau cas d'écran, l'y ajouter plutôt que de viser le vrai bundle.
- Si l'UI change (libellés, `data-testid`), adapter `app/cli/captures.ts` : il repère les écrans
  par `data-testid` (`file-input`, `current-bundle`, `player`, `primary`, `end`, `pain-N`, `note`,
  `save`, `confirm-finish`) et par libellés (« Commencer », « Passer », « Douleur »,
  « Imprévu », « Terminer »).
- Ce que les captures ne montrent pas (installation, partage, hors ligne, Wake Lock, vibration,
  son, lecture à 2 m) se vérifie sur un vrai téléphone : `docs/guide.md` § 4.
