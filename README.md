# sport-studio

Studio de sport personnel pour construire, faire et suivre des séances au poids du corps
(renfo, mobilité, souplesse, pauses bureau, exercices de kiné).

Un seul dossier sert de dépôt git, de coffre Obsidian et de projet Claude Code :

- les données sont des notes Markdown (+ PNG des postures), lisibles dans Obsidian ;
- une commande les valide et les compile en `bundle.zip` pour le téléphone ;
- une PWA hors ligne importe le bundle, guide la séance (minuteur) et tient le journal.

Aucune IA ni clé dans l'appli publiée : le « coach » est un ensemble de skills Claude Code qui proposent,
l'utilisateur décide.

## Données publiques et personnelles

Ce dépôt est public. Il ne contient que le code et le catalogue d'exercices génériques
(`catalogue/`). Tout ce qui est personnel (séances, programmes, journal, profil, santé) vit dans
`data/`, gitignoré, jamais commité ni poussé. Une garde anti-fuite (hook pre-commit) refuse tout
commit touchant `data/` ou une note publique portant un champ perso.

## Démarrer

```bash
pnpm install        # installe aussi le hook pre-commit (core.hooksPath = .githooks)
pnpm compile        # valide les notes, écrit data/build/bundle.zip
```

## Commandes

| Commande                  | Rôle                                                       |
| ------------------------- | ---------------------------------------------------------- |
| `pnpm dev`                | Appli en local (127.0.0.1)                                 |
| `pnpm build`              | Typecheck puis build de l'appli                            |
| `pnpm compile`            | Valide les notes et écrit `data/build/bundle.zip`          |
| `pnpm migrate <dossier>`  | Migration unique depuis des scripts sources                |
| `pnpm exo:publish <slug>` | Publie un exercice : `data/catalogue/` → `catalogue/`      |
| `pnpm leak-guard`         | Garde anti-fuite (aussi lancée en pre-commit)              |
| `pnpm captures [--demo]`  | Captures des écrans (3 formats, sombre ; `--clair` en plus) dans `data/captures/` |
| `pnpm figma:tokens`       | Jetons du thème (`app/web/style.css`) en JSON dans `data/figma/` |
| `pnpm figma:diff [export]` | Écarts de jetons entre le code et un export Figma           |
| `pnpm test`               | Tests (Vitest)                                             |
| `pnpm typecheck`          | Vérification des types (`vue-tsc`)                         |
| `pnpm lint` / `format`    | ESLint / Prettier                                          |

## Documentation

- [Guide d'utilisation](docs/guide.md) : ordinateur, build, téléphone, vérifier l'appli.
- [Formats de données](docs/donnees.md) : exercice, dose, séance, programme, bundle, journal, commandes.
- [Utiliser l'appli sur le téléphone](docs/telephone.md) : installer, importer, faire une séance, exporter.
- [Sources d'exercices](docs/sources.md) : ajouter vidéos, pages, PDF et images, index, de la source au catalogue.
- [Le studio](docs/studio.md) : séances, programme et profil en trois colonnes (dev seulement).

## État

Lot 17b : bilan (tests enchaînés), tests du programme, réponses du coach sur les notes. Ordre de mise
en ligne : publier l'appli, l'ouvrir une fois, puis envoyer le bundle.

Lots 1 à 3 faits : formats de données, compilation en bundle, migration, garde anti-fuite, PWA
téléphone (import, minuteur, journal, export), studio d'édition (dev). À venir : échange USB / wifi, PDF,
skills du coach.

Stack : TypeScript strict, Vue 3, Vite, Tailwind, Pinia, Dexie, zod, Vitest.
