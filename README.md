# sport-studio

Studio de sport personnel pour construire, faire et suivre des séances au poids du corps
(renfo, mobilité, souplesse, pauses bureau, exercices de kiné).

Un seul dossier sert de dépôt git, de coffre Obsidian et de projet Claude Code :

- les données sont des notes Markdown (+ PNG des postures), lisibles dans Obsidian ;
- une commande les valide et les compile en `bundle.zip` pour le téléphone ;
- une PWA hors ligne (à venir) importe le bundle, guide la séance (minuteur) et tient le journal.

Aucune IA ni clé dans l'appli : le « coach » est un ensemble de skills Claude Code qui proposent,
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
| `pnpm compile`            | Valide les notes et écrit `data/build/bundle.zip`          |
| `pnpm migrate <dossier>`  | Migration unique depuis des scripts sources                |
| `pnpm exo:publish <slug>` | Publie un exercice : `data/catalogue/` → `catalogue/`      |
| `pnpm leak-guard`         | Garde anti-fuite (aussi lancée en pre-commit)              |
| `pnpm test`               | Tests (Vitest)                                             |
| `pnpm typecheck`          | Vérification des types (`vue-tsc`)                         |
| `pnpm lint` / `format`    | ESLint / Prettier                                          |

## Documentation

- [Formats de données](docs/donnees.md) : exercice, dose, séance, programme, bundle, commandes.

## État

Lot 1 fait : formats de données, compilation en bundle, migration, garde anti-fuite. À venir : PWA
téléphone (import, minuteur, journal), studio d'édition, échange USB / wifi, PDF, skills du coach.

Stack : TypeScript strict, zod, Vitest ; à venir Vue 3, Vite, Tailwind, vite-plugin-pwa, Dexie.
