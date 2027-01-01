# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **État : lots 1 à 28 livrés, plus les lots N1 (nutrition : savoir et coach) et N2 (tour de taille).** Restes et essais à faire : `.specs/01_active/pwa/suivi-*.md` et `.specs/01_active/nutrition/suivi-*.md`.
> Détail lot par lot : `docs/historique-lots.md` (à lire seulement si l'histoire d'un choix compte ;
> y ajouter chaque nouveau lot, pas ici). Les sections ci-dessous décrivent le comportement actuel ;
> celles marquées « prévue » viennent du design.
> **Ordre de mise en ligne** : publier l'appli, l'ouvrir une fois, puis envoyer le bundle.

> **Dépôt public, données perso dans `data/` (gitignoré).** Rien de perso hors de `data/` : aucune
> séance, aucun programme, aucun journal, aucun profil, aucune info santé. `data/` n'est jamais
> commité ici, jamais poussé nulle part (pas même un dépôt privé), jamais envoyé à un service tiers.

## Projet

`sport-studio` : **studio de sport personnel**, sur le modèle de `../guitar-studio` — un seul dossier
qui est à la fois dépôt git, coffre Obsidian et projet Claude. Il contient tout le domaine
(catalogue d'exercices, séances, programmes, profil, savoir, journal) et une **PWA** pour
**construire, faire et suivre** des séances au poids du corps (renfo, mobilité, souplesse, pauses
bureau, exercices de kiné), et les **exporter en PDF**.

- Le **coach** n'est pas dans l'appli : ce sont des skills Claude Code (`.claude/skills/`) qui
  lisent les notes et **proposent** ; l'utilisateur **décide**. Aucune IA, aucune clé dans l'appli publiée ; le studio (dev seulement) a un onglet Claude qui passe par la commande `claude` locale, en lecture seule.
- La **source** de tout est en notes Markdown (+ PNG), lisibles dans Obsidian ; l'appli les
  **compile** en `bundle.zip` pour le téléphone.
- Le vault `secondbrain` ne porte qu'une note de lien vers ce studio et le plan de la semaine
  (`INDEX.md`), qui pointe vers le « Prochain geste » de `data/HUB.md` : le tenir à jour quand
  l'état du projet change. Le skill `coach` ne vit qu'ici.
- Design de référence : `.specs/01_active/pwa/design.md` (le v1 du 2026-11-25 est gardé à côté pour
  le comportement du minuteur, le journal et le PDF).
- Le travail est découpé en lots, un plan par lot (voir le design, § Lots).

## Commandes

Existent : `dev`, `build`, `preview`, `compile`, `migrate`, `exo:publish`, `exo:check`, `exo:image`, `exo:generer`, `postures:reprise`, `postures:encre`, `postures:reference`, `covers:detour`, `covers:lavis`, `leak-guard`, `captures`, `figma:tokens`, `figma:diff`, `coach:check`, `coach:revue`, `source:add`, `source:index`, `send`, `pull`, `share`, `backup`, `pdf`, `retours`, `test`, `typecheck`, `lint`,
`format`. Les autres sont **(prévu)**.

| Commande                    | Rôle                                                                |
| --------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                  | Appli + studio en local sur 127.0.0.1 (dev seulement)              |
| `pnpm build`                | Typecheck puis build de la PWA (GitHub Pages)                       |
| `pnpm preview`              | Sert le build localement                                            |
| `pnpm compile`              | Valide les notes, écrit `data/build/bundle.zip` ; refuse si `exo:check` trouve un défaut |
| `pnpm migrate <dossier>`    | Migration unique depuis les scripts du vault (refuse si déjà fait)  |
| `pnpm exo:publish <slug>`   | Publie un exercice : `data/catalogue/` → `catalogue/`               |
| `pnpm exo:check`           | Défauts d'écriture du catalogue (nom, consignes, tenue, geste) et des libellés de séance ; sortie ≠ 0 s'il y en a |
| `pnpm exo:image <png> <slug> [--posture <n>] [--couleur]` | Posture sur fond transparent, recadrée, 768 px → `catalogue/` ou `data/catalogue/` |
| `pnpm exo:generer <liste\|envoyer\|suivre\|poser\|refaire\|depenses>` | Postures du suivi générées par l'API Gemini (lot ou direct, `--oui` pour payer), planche, pose |
| `pnpm postures:reprise [--ecrire]` | Détoure toutes les postures existantes (mode couleur), à sec par défaut |
| `pnpm postures:encre [image.png …] [--fleche x,y,l,h] [--efface x,y,l,h] [--ecrire]` | Postures en couleur → encre, flèches rouges ou orange en rouille (`--fleche` / `--efface` : corriger une image, refaite depuis l'original) ; à sec par défaut, originaux gardés dans `data/archives/postures-couleur/` |
| `pnpm postures:reference <photo> <sortie.png> [--recadre x,y,l,h] [--efface "x,y …"]` | Photo de référence → figure détourée en gris sur fond blanc, image provisoire avant génération (usage privé, jamais publiée), via `uv` (`tools/reference-detour.py`) |
| `pnpm covers:detour <dossier> [--gap 6]` | Couvertures en trait → PNG transparents (`transparent/` aplats gardés, `transparent-traits/` traits seuls), via `uv` (`tools/covers-detour.py`) |
| `pnpm covers:lavis <dossier> [nom …]` | Couvertures au lavis → PNG transparents teintés `-creme` (fond sombre) et `-encre` (fond clair ou plaque papier) dans `<dossier>/teinte/` |
| `pnpm leak-guard`           | Garde anti-fuite (aussi en pre-commit)                              |
| `pnpm captures [--demo] [--clair] [--rapide] [--sauts]` | Captures sombres (clair en plus avec `--clair`, téléphone 360×640 seul avec `--rapide`) × 360×640 / 412×915 / 1440×900 → `data/captures/` (skill `captures`) ; `--sauts` (démo seulement) : zones du lecteur et de la saisie de test mesurées d'un état à l'autre → `rapport.md` + `sauts.json`, pas de PNG ; `--sauts --demo --studio` : le bureau du studio à 1280, 1440 et 1920 (0 px de saut, rien ne se chevauche, sortie ≠ 0 sinon) |
| `pnpm figma:tokens [--stdout]` | Jetons de `app/web/style.css` (deux thèmes en hexadécimal, px) → `data/figma/code-tokens.json` |
| `pnpm figma:diff [export.json] [--tolerance n]` | Écarts de jetons code ↔ export Figma (`data/figma/export.json`, table `design/figma-token-map.json`) ; sortie ≠ 0 s'il y en a (skill `figma`) |
| `pnpm coach:check [fichier]` | Valide les propositions du coach (toutes sans argument), le savoir et `data/conseils/` |
| `pnpm coach:revue [semaine\|mois] [date]` | Faits de la période (jours tenus, séances, activités, imprévus, douleurs, séries prévues par geste, notes, état des repères) pour la revue du coach |
| `pnpm source:add <url\|fichier\|dossier> [--titre "…"] [--groupe]` | Ajoute une source (vidéo, page, PDF, image) brute dans `data/sources/` ; `déjà là` si connue |
| `pnpm source:index`         | Écrit `data/sources/INDEX.md` (sources, états, exercices repérés) |
| `pnpm send`                 | Copie `bundle.zip` vers le téléphone (USB, MTP via `gio`), puis publie la date des données (branche `version`, rien d'autre ; `app/node/publish-version.ts`) |
| `pnpm pull`                 | Ramène les exports de journal du téléphone (USB)            |
| `pnpm share`                | Page wifi local + QR : télécharger le bundle (publie la date, comme `send`), déposer le journal |
| `pnpm backup`               | Archive datée de `data/` (sans `build/`, `captures/`, `pdf/`) vers `backupDir` (`studio.config.json`), sinon `~/Sauvegardes/sport-studio` |
| `pnpm pdf [--demo]`         | Fiches du jour (A4 portrait), fiches séance et calendrier par mois (A4 paysage) → `data/pdf/` |
| `pnpm retours [creer\|lire] [dossier]` | Document de vote (`data/retours/<date>-<sujet>/questions.json` → page HTML) ; réponses dans `reponses.json` |
| `pnpm test`                 | Vitest                                                              |
| `pnpm typecheck`            | `vue-tsc --noEmit`                                                  |
| `pnpm lint` / `pnpm format` | ESLint / Prettier (pas les `*.md`)                                  |

Un seul test : `pnpm vitest run chemin/du.test.ts` (ou `-t "nom du test"`).

## Arborescence (prévue)

```
sport-studio/                      dépôt public + coffre Obsidian + projet Claude
  app/                             code de la PWA (public)
  catalogue/<slug>.md + <slug>.png exercices génériques (public)
  catalogue.base                   Base Obsidian sur le catalogue
  .claude/skills/                  skills du coach (publics, aucun fait perso dedans)
  docs/                            doc publique d'usage
  .specs/                          gitignoré
  data/                            GITIGNORÉ — dépôt git local sans remote
    HUB.md                         tableau de bord
    catalogue/                     exercices `private: true` (+ PNG)
    seances/  programmes/  profil/  savoir/{sport,medical,nutrition}/
    conseils/  propositions/  journal/  reponses/
    parcours/                      parcours de footing (`footing.md` + cartes)
    sources/                       sources brutes, fiches, INDEX.md (`pnpm source:add`)
    travail/                       plans et états des chantiers de contenu en cours (reprise de session)
```

## Architecture (prévue)

Trois lieux de données, jamais mélangés :

| Donnée | Où | Qui écrit |
| ------ | -- | --------- |
| Catalogue générique | `catalogue/` (public) | studio, Obsidian, skill `catalogue` |
| Tout le perso | `data/` (gitignoré, local) | studio, Obsidian, skills du coach |
| Bundle importé, journal, ajustements | IndexedDB du téléphone | la PWA |

- **Catalogue** : une note par exercice — frontmatter `name`, `type`, `zones[]`, `movement?` (geste, renfo seulement), `muscles?` `{principal, aide}`, `joints?` (listes fermées, lot 16a), `equipment[]`, `needs[]?` (porte, barre, montant ; contrôlé contre `data/profil/materiel.md`), `place?`, `dose` par défaut,
  `postures[]` (image + libellé), `gaps[]?` (écarts de forme, en puces dans la note d'exercice ; écrits dans la note, pas de champ au journal), `refs[]?` (3 liens au plus : `url`, ou `vers` interne ; liens web seulement dans une note publique et dans le bundle, `app/domain/refs.ts`), `private` ; cues = liste en tête du corps de la note, une ligne par mot parmi Départ, Pieds, Jambes, Hanches, Dos, Bras, Regard, Geste, Souffle (`app/domain/cue.ts`, méthode dans le skill `catalogue`).
  **Règle de partage** : la note décrit l'exercice pour n'importe qui ; tout ce qui parle de
  l'utilisateur (son dosage, son palier, statuts, avis de soignant, douleur) vit dans `data/`.
  `private: true` → note et PNG sous `data/catalogue/`. Supprimer un exercice utilisé : refusé.
- **Séance** (`data/seances/<slug>.md`) : `phases[] → steps[]`. Phase à tours (lot 20) : `rounds: {count, between?, rest?}` (tours, secondes entre deux exercices, entre deux tours), déroulée par `app/domain/rounds.ts`. Étape = `id` **stable**, `slug` ou
  texte seul, `label`, `detail`, `dose` `{sets?, reps?, hold?, rest?, side?, duration?}`, `days?`,
  `status?` (`paused` | `caution`) ; `repere: <slug>` à la place de `slug` = étape de test (séance « bilan », lot 17b) ; `quick: true` sur une séance = accès rapide (ex. Bureau) ; `depart: true` = échauffement du bilan de départ (une seule, ni `quick` ni `daily`, sans étape `repere:`, jamais citée par un programme) ; `daily: true` = rangée sous la carte du jour (montrée
  chaque jour à l'accueil et à la page du jour, sauf si elle est l'élément principal ; exclusive avec
  `quick`, la compilation refuse les deux ; `type` conseillé) ; `refs[]?` comme un exercice. Modèles de départ dans `data/modeles/` (même format, hors bundle).
  **`detail` = texte affiché ; `dose` ne sert qu'au minuteur.**
- **Programme** (`data/programmes/`) : `start`, `weeks`, `goal`, `rules[]`, `tests?` (test prévu un jour donné, 2 par semaine au plus, 1 par jour, lot 17b), `cles?` (tests clés de Progrès, slugs de repères uniques, bundle `keys`, lot 21c), `blocks[]`. Bloc = une
  semaine type répétée N semaines + `changes[]` (ce qui diffère du bloc précédent). La note de
  séance est la **base**, les blocs des surcouches **cumulatives** ; la compilation résout les doses
  par semaine. Tout vise `seance` + `id` d'étape, jamais un index.
- **Progression jamais automatique** : journal → skill `coach` → proposition sourcée
  (`data/propositions/`) → acceptée, modifiée ou refusée dans le studio → entre dans le bloc suivant.
- **Journal** : par séance `{date, seance, programme?, semaine?, durée, douleur, note, steps[]}` ;
  par étape `{id, état, dose_prévue, dose_faite, raison?, douleur?, note?}`. Format 2 (sur-ensemble
  du 1) : `douleur` de séance facultative, `status?` (`stopped` + `plannedSteps` | `declared`, sans
  étapes), `note?`, activités libres (`label`, `durationMin?`, `replaces?`). « Passer » ne demande
  plus de raison. **Étape propre** = faite à la dose prévue, sans douleur signalée, douleur de fin
  absente ou ≤ 3; une séance déclarée ne compte pas, une arrêtée seulement pour ses étapes et ne tient pas le jour (on peut ensuite la marquer « Fait »).
  Convertible en ligne `| AAAA-MM-JJ | séance | 0-10 | note |`. **Imprévu** (lot 10b) : entrée
  `kind: imprevu` `{id, date, seance, reason?, note?, choice, to?, replacement?, progress?, pain?}`, un par
  séance et par jour (refaire écrase, « Annuler » efface) ; `replaces?` sur la séance légère faite à
  sa place ; jamais « manqué » ; le programme et le bundle ne changent pas.
- **Réponse du coach** (`data/reponses/`, lot 17b) : réponse à une note du journal, écrite par le skill `coach` (mode réponses), dans le bundle (`reponses.json`), montrée sous la note ; « Avant ta modification » si le texte de la note a changé depuis.
- **Repère** (`data/reperes/`, lot 15) : `label`, `how[]`, `kind` (`nombre | temps | distance | poids | longueur | palier`),
  `paliers` (aucun pour `longueur`, en cm), `every`, `status?: paused`, `lignes?` (lignes repères tracées sur la courbe, jamais le profil, lot 21c), `decides?` (ce que le résultat change), `movements?`, `objectifs?` (ids du profil, pour le coach seulement), `depart?` (bilan de départ, lot 18), `sides?: true` (`palier` noté par côté, lot 20 : le relevé garde G et D, le niveau retenu est le moins haut), `amount?` (`fois` | `secondes`, avec une version) et `debut?` (version proposée d'abord) pour `palier` ; relevé au journal (`kind: releve`, `mode?` : `declare` | `inconnu` | `passe` au départ, un déclaré n'est jamais un palier atteint), un test proposé par
  semaine, un palier atteint le reste, jamais de retard ni de série. **Renumérotation** (lot 19f) : réordonner les paliers d'un test `palier` passe par `renumbers: [{id, avant: [anciens libellés]}]` (permutation des paliers actuels, ids uniques, vérifiée à la compilation, passée dans `reperes.json`) ; à l'import, le téléphone remappe une seule fois par révision les relevés dont le `text` colle à l'ancien libellé (`app/domain/renumber.ts`, table Dexie `renumbered`), jamais de renumérotation silencieuse ni devinée.
- **Savoir** (`data/savoir/{sport,medical,nutrition}/`) : une note par sujet, `origine` (`soignant` > `vault` > `web`),
  `source` obligatoire, `date`, `confiance`, `concerne[]`. Recherche web : liste blanche, requêtes
  génériques, jamais le profil.
- **Conseil** (`data/conseils/`) : `text`, `source` (`moi` | `soignant` | `coach`), `anchor`
  (pour l'instant exercice ou séance seulement ; type de phase, jour, semaine et condition viendront
  plus tard). Max 2 par exercice, 3 par séance. Affiché à son ancre seulement, une ligne, jamais en popup pendant un minuteur ; désactivable (tout / par
  source). Avertissements `caution` et « consulter » : toujours affichés.
- **Objectifs** (`data/profil/objectifs.md`, lot 12b) : `objectifs[] {id, texte, rang: prioritaire |
  general, indicateur?}`, écrits avec l'utilisateur, lus par le coach, validés par `coach:check`,
  jamais dans le bundle. **Proposition de programme** (`kind: programme`) : `complet` ou `suite`
  (remplace les blocs pas encore commencés), `seances[]` (notes de proposition citées),
  `repartition[]` (chaque objectif, où il est travaillé) ; relue et acceptée dans le studio
  (`/studio/propositions/<note>`), « Je prends » bloqué tant qu'une séance citée n'est pas prise ; une
  répartition incomplète ne bloque pas au studio (erreur de `coach:check` seulement).
- **Compilation** : notes → `bundle.zip` `{manifest.json, exos.json, seances.json, programme.json,
  conseils.json, reponses.json, postures/}`. Le profil n'y entre jamais, sauf le nom des endroits surveillés et leur dernière intensité datée (`endroits.json`, lot 27), jamais les mots des notes ni un avis.
- **Échange** : USB (`send` / `pull`) ou wifi (`share`). Sur le téléphone : bouton Importer ou
  *Partager → Sport Studio* (`share_target`) ; une PWA ne surveille pas de dossier et ne peut pas
  interroger l'ordinateur en HTTP. Téléphone absent → message « copie à la main : … ».
- **Ajustements téléphone** : par étape (`id`), consignés au journal ; à l'import, ils survivent
  seulement si la dose résolue de l'étape n'a pas changé.
- **Minuteur** (dose → interaction) : `hold` → compte à rebours ; `reps` → « Série faite » ;
  `rest` → repos auto ; `side` → G puis D ; `duration` → long compte à rebours ou « Fait » ; dose
  non structurable → « Fait ». Étapes filtrées par jour.
- **Jour tenu** = élément principal du jour fait (séance légère ou activité `replaces` comprises) ; une séance arrêtée ne tient pas le jour (la carte la montre arrêtée) ;
  le repos santé n'en est plus un ; jour sans élément principal = tenu s'il porte une activité ou
  une séance hors `quick` (des pauses bureau déclarées ne tiennent pas un jour) ; activités non guidées (vélo, marche, karaté) = cochées « Fait ». Un seul compte (`app/domain/held.ts`, `heldWeek` / `heldMonth`) pour Suivi et `coach:revue` : la **semaine** dit « tenus sur prévus » (prévus = éléments principaux effectifs ; une séance décalée compte au jour d'arrivée, « Pas aujourd'hui » sort des prévus ; les autres jours tenus sont « en plus »), le **mois** dit seulement « n jours tenus » ; jamais de série ni de badge.
- **PDF** : vues d'impression dans l'appli (`@page`, `window.print()`) ; `pnpm pdf` en Chrome
  headless.
- **Sauvegarde** : `data/` = dépôt git local sans remote ; `pnpm backup` vers un disque local.
- **Garde anti-fuite** (lot 1, `pnpm leak-guard`, hook pre-commit) : refuse tout commit touchant
  `data/` et toute note de `catalogue/` portant un champ perso.
- Hors v1 : suivi des repas (calories, photos, scan ; le savoir sur l'alimentation existe, lu par le coach), IA dans l'appli, APK, synchro auto, serveur, comptes, édition sur le
  téléphone.

## Stack et conventions

Reprise de `../cover-studio` : Vue 3 Composition API + TypeScript strict, Vite, Tailwind 4,
reka-ui + composants shadcn-vue, Pinia, zod, vue-router, @vueuse/core, lucide, vite-plugin-pwa,
Dexie (IndexedDB), pnpm, vitest. Pas de Nuxt, pas d'Astro, pas de TanStack sans besoin concret.
Style FP : fonctions pures pour le domaine (dosage, minuteur, résolution de programme, compilation,
export), composants minces. UI en français.

- Images = **postures seules** (PNG générés en couleur avec Gemini, prompt fixe dans le skill `catalogue`, puis passés à l'encre).
  Jamais de texte incrusté : nom, description, dosage sont des métadonnées affichées en texte.
- Toute donnée importée est validée (schéma) ; fichier invalide → message clair, rien d'écrasé.
- Hors ligne d'abord : la séance ne dépend jamais du réseau.
- Processus : superpowers (design → plan → TDD → revue). Specs dans `.specs/` (gitignoré) ;
  `docs/` = doc publique d'usage.

## Skills du projet

| Skill | Rôle |
| ----- | ---- |
| `coach` (existe) | journal + profil + savoir → propositions sourcées (séance, séance légère, progression, conseils, bilan et tests du programme) ; réponses aux notes (lot 17b) ; revue semaine / mois, où il parle aussi d'alimentation ; programme (objectifs → séances + programme complet ou bloc suivant) |
| `catalogue` (existe) | PNG → note d'exercice ; porte le prompt Gemini de style |
| `savoir` (existe) | recherche web sur liste blanche (`app/domain/savoir-sources.ts`) → notes sourcées (sport, médical, nutrition) |
| `sources` (existe) | sources brutes (`data/sources/`) → fiches d'exercices → tri contre le catalogue ; passe la main à `catalogue` |
| `import-vault` (existe) | copie les notes utiles de `secondbrain`, garde le lien |
| `retours` (existe) | choix à faire juger par l'utilisateur → document de vote en lot (contexte, images, options, note), réponses en JSON |
| `ux` (existe) | expert UX/UI : **à lancer avant tout travail d'écran** et à chaque avis de design ; lit et complète les consignes de l'utilisateur (`data/design/consignes.md`) et la recherche ; références → flux → maquettes → accord → code ; critique par l'agent `expert-ux` |
| `figma` (existe) | parité Figma ↔ code : vérifier (jetons, écrans côte à côte), implementer (Figma → code), repliquer (code → Figma) ; tables `design/figma-map.json` et `design/figma-token-map.json`, clé du fichier dans `data/figma.json` (gitignoré). Lot 19h : jetons de statut, d'articulation, de panneau et de plaque d'arrêt en variables Figma (`figma:diff` à 0) ; composants carte de statut, « Précédent », champ −/+, actions de feuille, tuiles d'échelle, « Autre chose » et case du programme ; lecteur au gabarit fixe (5 états × 2 thèmes) et fin de séance, carte arrêtée, Autre chose, Programme, fiche d'exercice, Données en calques, à côté des anciens cadres (jamais de suppression) ; bilan, départ et saisie de test non dessinés |

Les skills décrivent une méthode ; ils ne contiennent jamais un fait du profil.

## Compétences attendues

### Design (mobile + impression)

Comportement actuel, par écran. Détail visuel : `DESIGN.md` ; usage : `docs/telephone.md`, `docs/studio.md` ;
anciennes règles lot par lot : `docs/historique-lots.md`. **Quand un écran change, réécrire sa ligne ici**, ne
jamais ajouter de paragraphe « l'emporte sur… ».

#### Règles communes

- **Direction** A « Terre » : tons de terre chauds, un accent (citron en sombre, olive en clair ; bouton plein
  `--primary` à l'encre sur clair et sur papier), un seul bouton plein par écran. « Fait » = inversion ; jamais de série,
  de badge ni de « manqué ». Cadre produit : `PRODUCT.md`. Jetons dans `app/web/style.css`, contrastes
  vérifiés par `app/web/style.contrast.test.ts`.
- **Statuts** : `--status-*` réservés aux messages de système (`StatusCard`, `StatusPill` sur une ligne). Signe du coach : `CoachBadge` partout.
- **Puce** (`--dot`) : un seul sens, « il y a quelque chose ici » (mot écrit, données à importer, test prévu), une seule
  couleur, cernée du fond ; aujourd'hui = contour (bande de la semaine : accent, tuile pleine s'il est affiché), jamais une puce.
- **Rien ne bouge** d'un état à l'autre, la place est réservée : `pnpm captures --sauts --demo` (0 écart), avec
  `--studio` pour le studio.
- **Signes** : › nouvelle page, ˅/˄ dépliage sur place, aucun signe = feuille, ‹ rond 48 px = retour (jamais sur une
  page de jour). Garde `app/web/signs.test.ts`, règles dans `DESIGN.md` § « Règles de navigation ». Barre de
  détail h-14, ‹ puis titre `text-lg`.
- **Douleur** : une seule échelle, 0 à 10 (`app/domain/pain.ts`, `PainScale` à curseur), mots de la HAS (aucune, faible,
  modérée, intense, insupportable).

#### Téléphone

- **Navigation du bas** (`BottomNav`) : Accueil / Séances (`/exercices`) / Progrès (`/suivi`) / Paramètres, sur ces
  pages et sur une page de jour ; jamais sur un écran immersif. Puce sur Paramètres = données plus récentes à importer.
- **Accueil** : tête `DayHead` (« Aujourd'hui », date, icône ronde Calendrier), bande de la semaine figée (réglage
  « Montrer la semaine », `useShowWeek`, accueil seulement), carte du jour, rangées `daily` (`DayRow`), puis repli fermé
  « En plus, si tu veux · n » (`app/domain/hub-split.ts`, aujourd'hui seulement ; une séance en cours n'y est
  jamais cachée) : éléments secondaires, pause (`PauseLine`), test, « Ajouter » (`/autre?ajout=1`). Bilan de départ non fini =
  sa carte remplace celle du jour, la séance prévue passe en rangée (`DayPanel`). « Fait » déclaré : bandeau « Annuler » 6 s.
- **Carte du jour** (`DayCard`) : même squelette dans tous les états, couverture au lavis sur plaque papier
  (`app/web/lib/covers.ts`), toute la carte → fiche. Le bouton principal dit l'action tant qu'il reste à faire
  (« Ouvrir », « Fait », « Reprendre »), puis l'état prend sa place (« Fait », « À vendredi », « Pas aujourd'hui ») : un mot
  sur un halo flou (`.state-halo`, vert pour « Fait », gris sinon), pas un bouton ; seul le crayon modifie. Arrêtée ou en cours : un tiret par exercice. Pas
  faite : papier à 60 % (`--card-off`). Faite : confettis au bord. En bas, une seule rangée : bouton ou état (40 px) à
  gauche, crayon rond et carnet rond (le mot seul, puce s'il est écrit) à la suite, chacun à sa largeur : ils suivent celle du mot (voulu).
- **Modifier** (crayon → `ModifySheet`) : activité faite → directement sa feuille durée + distance, « Pas fait » en texte tout en bas (la liste seulement si la séance qu'elle remplace peut encore se reporter). Sinon, en premier « Remettre aujourd'hui » (retirée, reportée) ; puis « Reporter à demain » (même si demain porte déjà une séance ; même semaine,
  48 h jambes gardées ; sinon premier jour libre), « Autre séance ou activité » (→ `/autre`, une seule liste), « Pas
  aujourd'hui » sans question. Aucun choix plein.
- **Page d'un jour** (`/jour/:date`) : même tête et même bande que l'accueil (toucher un jour remplace la page,
  aujourd'hui ramène à l'accueil) ; ni « Commencer » ni ▶ ; « Modifier » ; une ligne « Le coach a répondu » vers
  Notes ; « Imprimer » seulement si le réglage est coché. Domaine `dayAgenda`, composables `useDayState` / `useDayModify`.
- **Fiche séance** : couverture sur plaque papier (‹ et « Favori » ronds de 48 px ; en-tête simple sans couverture),
  titre, tuiles de faits, une rangée par étape (vignettes alignées), « Imprimer » en bas. Toucher une rangée (›) explique
  l'exercice avant de commencer (`?exercice=<id>`, `ExerciseGuide` avec « ‹ Préc. · n / N · Suiv. › » ; pas pour un test). Pied
  collant : « Commencer » plein (la séance part d'ici), « Fait » en contour pour une séance qu'on peut déclarer. Un autre jour
  (`?jour=` ou `?date=`), pas de « Commencer ». « Ajuster » seulement si « Ajuster les doses sur le
  téléphone » est coché (décoché par défaut).
- **Lecteur** : gabarit fixe. Haut en papier : frise, « Phase · n / N », ••• puis ⓘ à droite ; image dans toute la
  place libre, retournée selon le côté (`side: {word?, shown?}` de l'exercice), icône du type sans posture ; nom collé à
  l'image. `caution` : bandeau au-dessus du panneau, jamais rogné, visible aussi au repos. Panneau sombre
  (`--player-panel`) : côté en toutes lettres, un segment ou une pilule G / D par passage (`SetTrack`), chiffre
  centré, barre ; « ‹ Préc. » · rond 72 px (Play / Pause, ou coche pour compter une série) · « Suiv. › » (passe l'exercice).
  Repos = autre écran, tout citron, sans image : « −15 s », « +15 s », « Passer » ; le temps pour se placer est pris
  dessus (`splitRest`). ⓘ (`ExerciseGuide`, encadrés, dose en tête, un encadré par geste si les variantes sont numérotées) met en pause. Note plein écran (`PlayerNote`).
  Menu : « Ajouter un tour » (en plus, jamais compté dans le prévu), « Refaire » (garde le premier passage, note le
  second en plus, `redone`), « Ajuster la dose » avec le réglage. Tours : liste ou image au choix
  (`useRoundsView`). Fin « Bravo », sans compte de jours ni bouton « Note ». Wake Lock, vibration + bip ; « Voix »
  coupée par défaut, voix française locale seulement (`useVoice`).
- **Séances** (`/exercices`) : grille illustrée (`SeanceTile`), favorites, tri retenu (`useSeanceOrder`), « Autres
  séances · n » ; filtres et replis gardés au retour d'une fiche (`useSeancesPlace`) ; catalogue filtré par partie du corps (`BodySheet`) → fiche d'exercice en lecture seule
  (`/exercice/:slug` : la même `ExerciseGuide` que dans une séance, dose « Pour commencer » ; muscles, articulations,
  matériel et références dans le repli `ExerciseMore`).
- **Progrès** (`/suivi`) : test de la semaine (`WeekTestRow`), « Tests clés » (`KeyTestTile` + `MiniCurve`, choisis par
  `cles` du programme, `app/domain/key-tests.ts` ; pas de section sans `cles`), « Tous les tests » (en pause repliés),
  Notes. Fiche `/suivi/tests/:slug` : image du résultat, paliers en lignes (`LevelRow`), « Ce que ça change »,
  dernier résultat en tête pour un test sans paliers, courbe dès deux résultats (`releveCurve`, `lignes` en pointillé, nommées dessous), liste corrigeable, « Noter ».
- **Saisie d'un test** : chrono = 5 s pour se placer, puis le temps monte (`ChronoMeasure`) ; par côté (`SidesInput`) ;
  pesée = date et heure sur une ligne, case « À jeun » (`time`, `fasting` au relevé).
- **Footing** : « Fait » (carte ou rangée) ouvre la feuille durée + distance (sans mot), rien n'est écrit avant ; parcours connus en tuiles avec leur tracé (carte derrière en option), ou une autre distance
  (`distanceKm`, `parcours` au journal). Un vrai nom de lieu, un tracé ou une carte ne sort jamais de `data/` (sauf le bundle).
- **Notes** (`/suivi/notes`) : une carte par jour, repliée sauf la plus récente (`?jour=` en ouvre une autre), puces
  « Toutes » / « Réponses du coach », « + » en haut. La note du jour peut viser un endroit (sens, intensité ;
  `kind: endroit` au journal).
- **Calendrier** (`/calendrier`, `?mois=AAAA-MM`) : mois en tuiles (`MonthGrid`), toutes les semaines du programme
  (`ProgrammeCard`), feuille d'un jour (`CalendarDaySheet`). `/programme` et `/suivi?mois` y redirigent.
- **Paramètres** (`/parametres`) : un seul écran, Téléphone, Séance, Affichage, Impression. Téléphone (`DataPanel`) :
  « Données » (« Importer », qui lit seulement) et « Journal » (« Exporter », qui écrit seulement), chacune avec sa date et sa
  `StatusPill` ; le reste sous « Autres actions ». L'ouverture, le retour au premier plan et l'arrivée sur Paramètres
  font les deux seuls (`useSync().auto`) si l'accès au dossier est donné. Même sans accès, la date publiée en ligne
  (`usePublished`, branche `version`) dit « Nouvelles données », « À jour » ou « Pas de réseau » ; date jamais lue :
  ne jamais dire « à jour ». Rappel par fichier `.ics` (pas de notification programmée possible sans serveur).

#### Studio (ordinateur, dev seulement)

- **Rubriques** (`StudioShell`) : Profil · Objectifs · Plan · Calendrier · Séances · Exercices ; « Idées du coach »,
  Footing et « Mes consignes » dans « … ». `/studio` ouvre le plan en cours. « Envoyer au téléphone » compile et envoie.
- **Pages entières** : on lit d'abord, on touche pour modifier, un volet à droite, enregistrement seul (600 ms, « Annuler »
  8 s) ; Profil seulement : « Enregistrer » / « Annuler », rien d'écrit avant. Annuler / rétablir dans l'en-tête
  (`HistoryButtons`, Ctrl+Z, Ctrl+Maj+Z) sur Plan, Séance, Exercice et Profil, perdu après un rechargement. Une étape
  remise retrouve ses doses du plan (`giveBack`), jamais par-dessus un plan changé depuis.
- **Anciens éditeurs** : `/reglages` d'une séance ou d'un exercice, « Tous les réglages › » du plan. Trois colonnes,
  brouillons gardés, rien d'écrit avant « Enregistrer » ; colonne de droite en onglets (`RightColumn` : travail,
  Références, Claude) ; « Cette séance travaille » (`SeanceBalance`, `app/domain/coverage.ts`).
- **Plan** (`/studio/plan/<slug>`, `PlanPage`) : une ligne par jour, une colonne par semaine
  (`app/domain/plan-grid.ts`, écriture par `week-type.ts` et `plan-choices.ts` ; `blocks[]` et `changes[]` gardent leur format).
  La dose d'une séance du plan se change ici. « À regarder » (`plan-alerts.ts`) : règles de `data/profil/regles.md` et du
  projet, avec leur origine ; prévient, ne bloque ni ne corrige jamais seul ; « C'est voulu » = `voulu` dans la
  note. `cibles` et `voulu` jamais dans le bundle.
- **Calendrier** : dates réelles, fait et décalé, jamais la construction du plan ; ses gestes vont dans
  `data/journal/` (`app/node/studio-journal.ts`), pas sur le téléphone.
- **Séances** : « Dans le programme / Autres / Anciennes » (`app/domain/seance-use.ts`).
- **Profil** (`/studio/profil`) : lit et écrit `data/profil/fiche.md` (`app/domain/fiche.ts`, `useFiche`), résumé à tenir
  en phase avec les notes du profil. Matériel : volet écrit dans `data/profil/materiel.md`. Endroits :
  `endroits[].notes[]` = `{du, au, texte?, tendance?, intensite?}` (`app/domain/endroit-notes.ts`), douze derniers mois en
  semaines. Contexte, historique et avis entiers s'écrivent dans Obsidian ou avec le coach.
- **Objectifs** (`/studio/objectifs/<n>`, `app/domain/objectif-view.ts`) : où on en est, chemin, exercices, jours du plan. Le
  numéro est le rang affiché : jamais l'id dans l'adresse. Édition : `/studio/objectifs/modifier`.
- **Tests** (`/studio/tests`, sous Objectifs) : sur un repère existant, le type est figé et les paliers d'origine ne se
  retirent ni ne se réordonnent (garde de renumérotation) ; « Supprimer » refusé si une séance ou un programme le cite.
- **Footing** (`/studio/parcours`) : une seule note, `data/parcours/footing.md` (`app/domain/parcours.ts`).
- **Idées du coach** (`IdeesDesk`) : « Je prends », « Garder pour plus tard », « Non merci ».
- **Claude** (`app/node/studio-claude.ts`, `POST /api/studio/claude`) : lecture seule, n'écrit jamais ; profil et santé
  lus seulement si « Avec mon profil et ma santé » est coché.
- **Confidentialité** : jamais de texte du profil dans une URL, `localStorage`, un message d'erreur ou la console ;
  `data/profil/pieces/` jamais lu ni servi.

#### Impression et outils

- **PDF professionnel** : grille typographique, hiérarchie claire (séance → phase → exercice),
  `@page` A4, `break-inside: avoid` par exercice, pas d'en-têtes navigateur, lisible imprimé en
  N&B. Référence : semainier (A4 paysage), une page par séance. **Fiche du jour** : A4 portrait,
  une page par jour de la semaine (sans date), grille de cartes (nom, posture, dose), postures de
  même taille, accent seulement sur le filet d'en-tête, pied de sécurité ; route `/imprimer/jour/:jour?`.
- Utiliser les skills `impeccable:impeccable` / `frontend-design:frontend-design` pour la direction
  visuelle, et `modern-web-guidance` pour les API web (PWA, share target, Wake Lock, print).

### Sport (principes que l'appli et le coach doivent rendre faciles, pas contourner)

- Ordre d'une séance : échauffement en mouvement → corps → retour au calme. Ne pas le réordonner.
- Souplesse **active** (mobilité) avant l'effort ; **passive** (tenue ~30 s) après, à chaud.
  Jamais de tenue passive longue à froid ni juste avant un effort intense.
- Séries : finir avec 1–2 répétitions en réserve ; repos ~60 s.
- Progression lente : un seul palier de plus à la fois, quand le palier est propre deux séances
  de suite. Régularité avant intensité : une petite séance tenue compte. Le coach propose aussi de
  tenir ou de redescendre.
- 48 h entre deux charges dures sur les jambes.
- Vocabulaire : séance, phase, étape, série, répétition, tenu, repos, côté, palier, bloc, programme.

### Médical (garde-fous — ni l'appli ni le coach ne sont des soignants)

- Aucun diagnostic, aucune hypothèse sur une cause, aucun conseil de traitement dans l'UI, le code
  ou les propositions du coach.
- Échelle de douleur 0–10 : au-delà de 3, on arrête l'exercice, pas la séance — l'UI propose
  « Passer », jamais « continuer malgré la douleur ».
- Statuts d'étape : `paused` (masquée, décidée par l'utilisateur ou un soignant) et `caution`
  (affichée avec avertissement). L'appli ne lève jamais une pause d'elle-même ; sur une étape
  `paused` / `caution`, le coach ne propose que « voir avec le soignant ».
- Avis de soignant : cité tel quel, daté, jamais reformulé ; il l'emporte sur toute autre source.
- Signaux d'alerte (engourdissement, perte de force, douleur continue, réveils nocturnes) : message
  « consulter », rien d'autre.
- Les données santé (profil, douleur, notes, statuts) restent dans `data/` et sur le téléphone.

## Migration (lot 1, une fois)

Source : scripts sport du vault `secondbrain` (`exos.py`, `seances.py`, `art/` ; chemin dans le
design).
Tous les exercices arrivent dans `data/catalogue/` (`private: true`) ; l'utilisateur publie ensuite
un par un. La semaine et les règles actuelles deviennent un programme à un seul bloc. Les scripts du
vault sont archivés une fois le PDF de l'appli à niveau.
