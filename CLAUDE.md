# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **État : lots 1 à 23 livrés** (lot 23 : studio, parcours, références, Claude ; reste dans `.specs/01_active/pwa/suivi-lot23.md`), ainsi que les dettes 2 et 3 et l'apprentissage des sources.
> **Lot 24** (studio au calme, accueil allégé, voix, rappel) : fusionné dans `main` le 2026-12-23, essais sur le téléphone à faire (`.specs/01_active/pwa/suivi-lot24.md`).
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
| `pnpm send`                 | Copie `bundle.zip` vers le téléphone (USB, MTP via `gio`)   |
| `pnpm pull`                 | Ramène les exports de journal du téléphone (USB)            |
| `pnpm share`                | Page wifi local + QR : télécharger le bundle, déposer le journal |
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
    seances/  programmes/  profil/  savoir/{sport,medical}/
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
  `status?` (`paused` | `caution`) ; `repere: <slug>` à la place de `slug` = étape de test (séance « bilan », lot 17b) ; `quick: true` sur une séance = accès rapide (ex. Bureau) ; `depart: true` = échauffement du bilan de départ (une seule, ni `quick` ni `daily`, sans étape `repere:`, jamais citée par un programme) ; `daily: true` = section « Petits plus » (montrée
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
  absente ou ≤ 3; une séance déclarée ne compte pas, une arrêtée seulement pour ses étapes et ne tient pas le jour (on peut la déclarer « Je l'ai faite »).
  Convertible en ligne `| AAAA-MM-JJ | séance | 0-10 | note |`. **Imprévu** (lot 10b) : entrée
  `kind: imprevu` `{id, date, seance, reason?, note?, choice, to?, replacement?, progress?, pain?}`, un par
  séance et par jour (refaire écrase, « Annuler » efface) ; `replaces?` sur la séance légère faite à
  sa place ; jamais « manqué » ; le programme et le bundle ne changent pas.
- **Réponse du coach** (`data/reponses/`, lot 17b) : réponse à une note du journal, écrite par le skill `coach` (mode réponses), dans le bundle (`reponses.json`), montrée sous la note ; « Avant ta modification » si le texte de la note a changé depuis.
- **Repère** (`data/reperes/`, lot 15) : `label`, `how[]`, `kind` (`nombre | temps | distance | poids | palier`),
  `paliers`, `every`, `status?: paused`, `lignes?` (lignes repères tracées sur la courbe, jamais le profil, lot 21c), `decides?` (ce que le résultat change), `movements?`, `objectifs?` (ids du profil, pour le coach seulement), `depart?` (bilan de départ, lot 18), `sides?: true` (`palier` noté par côté, lot 20 : le relevé garde G et D, le niveau retenu est le moins haut), `amount?` (`fois` | `secondes`, avec une version) et `debut?` (version proposée d'abord) pour `palier` ; relevé au journal (`kind: releve`, `mode?` : `declare` | `inconnu` | `passe` au départ, un déclaré n'est jamais un palier atteint), un test proposé par
  semaine, un palier atteint le reste, jamais de retard ni de série. **Renumérotation** (lot 19f) : réordonner les paliers d'un test `palier` passe par `renumbers: [{id, avant: [anciens libellés]}]` (permutation des paliers actuels, ids uniques, vérifiée à la compilation, passée dans `reperes.json`) ; à l'import, le téléphone remappe une seule fois par révision les relevés dont le `text` colle à l'ancien libellé (`app/domain/renumber.ts`, table Dexie `renumbered`), jamais de renumérotation silencieuse ni devinée.
- **Savoir** (`data/savoir/`) : une note par sujet, `origine` (`soignant` > `vault` > `web`),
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
- Hors v1 : alimentation, IA dans l'appli, APK, synchro auto, serveur, comptes, édition sur le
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
| `coach` (existe) | journal + profil + savoir → propositions sourcées (séance, séance légère, progression, conseils, bilan et tests du programme) ; réponses aux notes (lot 17b) ; revue semaine / mois ; programme (objectifs → séances + programme complet ou bloc suivant) |
| `catalogue` (existe) | PNG → note d'exercice ; porte le prompt Gemini de style |
| `savoir` (existe) | recherche web sur liste blanche (`app/domain/savoir-sources.ts`) → notes sourcées |
| `sources` (existe) | sources brutes (`data/sources/`) → fiches d'exercices → tri contre le catalogue ; passe la main à `catalogue` |
| `import-vault` (existe) | copie les notes utiles de `secondbrain`, garde le lien |
| `retours` (existe) | choix à faire juger par l'utilisateur → document de vote en lot (contexte, images, options, note), réponses en JSON |
| `ux` (existe) | expert UX/UI : **à lancer avant tout travail d'écran** et à chaque avis de design ; lit et complète les consignes de l'utilisateur (`data/design/consignes.md`) et la recherche ; références → flux → maquettes → accord → code ; critique par l'agent `expert-ux` |
| `figma` (existe) | parité Figma ↔ code : vérifier (jetons, écrans côte à côte), implementer (Figma → code), repliquer (code → Figma) ; tables `design/figma-map.json` et `design/figma-token-map.json`, clé du fichier dans `data/figma.json` (gitignoré). Lot 19h : jetons de statut, d'articulation, de panneau et de plaque d'arrêt en variables Figma (`figma:diff` à 0) ; composants carte de statut, « Précédent », champ −/+, actions de feuille, tuiles d'échelle, « Autre chose » et case du programme ; lecteur au gabarit fixe (5 états × 2 thèmes) et fin de séance, carte arrêtée, Autre chose, Programme, fiche d'exercice, Données en calques, à côté des anciens cadres (jamais de suppression) ; bilan, départ et saisie de test non dessinés |

Les skills décrivent une méthode ; ils ne contiennent jamais un fait du profil.

## Compétences attendues

### Design (mobile + impression)

- **Direction** (lot 11a) : A « Terre », tons de terre chauds, un accent (citron en sombre, olive en clair ; bouton plein `--primary` à l'encre sur clair et sur papier),
  « fait » par inversion, jamais de vert de réussite ni de rouge d'échec, un seul bouton plein
  par écran. Cadre produit : `PRODUCT.md` ; système visuel (jetons, typo, icônes, postures,
  mouvement) : `DESIGN.md`. Jetons dans `app/web/style.css`, contrastes vérifiés par
  `app/web/style.contrast.test.ts`.
- **Statuts et états** (lot 19e) : `--status-*` et `StatusCard` pour les messages de système (import, saisie, avertissement) ; « fait » reste une inversion, jamais de série ni de badge. Carte du jour arrêtée : un tiret par exercice (lot 20), fin de séance sans bouton « Note », Autre chose en grille de 3, Programme en carte à segments par semaine (lot 21), fiche d'exercice avec silhouette puis une liste.
- **Écran de séance** (lots 19d, 20) : gabarit fixe à l'exercice (`pnpm captures --sauts --demo` : 0 écart). Haut en papier à fond perdu : frise et « Phase · n / N », ⓘ, image toujours réservée (icône du type sans posture), nom collé à l'image (dose en tête de ⓘ). Panneau sombre (`--player-panel`) : état en cours (série, côté), •••, chiffre centré à police unique, barre ; « ‹ Préc. » · rond 72 px (Play / Pause, coche en contour pour compter une série, pleine un instant avant la suite) · « Suiv. › » (passe l'exercice), sans légende ; menu (« Ajouter un tour » dans une phase à tours : en plus, jamais compté dans le prévu ; « Refaire », « Ajuster la dose » avec le réglage). Repos = autre écran, tout citron, sans image : « −15 s », « +15 s » et « Passer ». `caution` : bandeau en haut du panneau, jamais rogné, visible aussi au repos. Wake Lock, vibration + bip.
- **Fiche séance** (lot 14b) : couverture sur plaque papier avec contrôles ronds de 48 px (retour,
  « Imprimer » cette seule séance, « Favori »), titre, tuiles durée / exercices / matériel, bouton
  plein « Commencer » collant (la séance part d'ici) ; « Fait » en contour pour une pause ou
  une séance secondaire / « Petits plus » d'aujourd'hui (bandeau « Annuler » 6 s à l'accueil) ;
  sans couverture, en-tête simple à boutons en contour ; ouverte d'un autre jour (`?jour=` ou
  `?date=`), pas de « Commencer » ;
  une rangée par étape, « Ajuster » (seulement si le réglage « Ajuster les doses sur le
  téléphone » est coché, décoché par défaut) compact aligné sur le nom, vignettes alignées (la place d'une
  posture est gardée si une étape de la séance en a une).
- **Progrès** (`/suivi`, lots 17a, 21c ; ex-Suivi) : ligne « Cette semaine » des tests prévus (`WeekTestRow`, « Noter »), « Tests clés » (`KeyTestTile` + `MiniCurve`, choisis par `cles` du programme, écart « depuis le départ » par `keyTiles` / `gapText` dans `app/domain/key-tests.ts`), « Tous les tests » (en pause repliés), Mes notes. Sans `cles` (bundle d'avant), pas de section « Tests clés ». Plus de mois, de carte « Prochain bilan » ni de « n jours tenus » (jamais de série ni de badge). `/suivi/tests` y redirige ; fiche `/suivi/tests/:slug` (image du résultat, paliers, « Ce que ça change », courbe dès deux résultats avec `lignes`, `releveCurve`, liste corrigeable, « Noter »). **Mes notes** (`/suivi/notes`) : toutes les notes, « Noter pour aujourd'hui ».
- **Calendrier** (lot 21b, `/calendrier`, `?mois=AAAA-MM`) : mois ‹ › en tuiles (`MonthGrid`, aujourd'hui en contour, jours tenus inversés, point de test), `ProgrammeCard` (carte à segments par semaine), feuille d'un jour (`CalendarDaySheet` : prévu, « Modifier », « Voir le jour › »). `/programme` et `/suivi?mois` y redirigent. Icône ronde Calendrier (`to-calendar`) dans `DayHead` de l'accueil et des pages de jour (qui n'ont plus de ‹).
- **Navigation** (lot 21a) : signes › nouvelle page, ˅/˄ dépliage sur place, aucun signe = feuille, ‹ rond 48 px = retour ; barre de détail h-14, ‹ puis titre `text-lg` ; garde `app/web/signs.test.ts` ; règles dans `DESIGN.md` § « Règles de navigation ». Domaine `dayAgenda`, composables `useDayState` / `useDayModify`.
- **Page d'un jour** : bande de la semaine en tête (jour affiché en contour épais, aujourd'hui en
  contour franc ; toucher un jour remplace la page, aujourd'hui ramène à l'accueil). Lot 14b : en
  lecture (ni « Commencer » ni ▶), libellé « Jour passé » / « Jour à venir », « Modifier » en feuille. « Imprimer » seulement si le réglage est coché (lot 14f).
- **Accueil** (lot 14a) : en-tête « Aujourd'hui » + date au palier Headline (sans soulignement, sur
  une ligne : mois abrégé si elle est longue, `headDate`) ; bande de la
  semaine en tuiles (numéro, jour, marque d'état ; jour tapable → page du jour) ; carte du jour
  illustrée (surtitre « Séance du jour » + étiquette d'état, toute la carte → fiche de la séance, « durée · matériel », couverture au
  lavis à droite sur plaque papier, agrandie et coupée par le bord, `app/web/lib/covers.ts`), un seul bouton plein (« Commencer »,
  « C'est fait », « Reprendre »), bouton ⇄ « Modifier » → feuille `ModifySheet` (« Reporter à demain », « Changer
  de séance » → `/autre`, « Pas aujourd'hui » sans question ; aucun choix plein), « Commencer » ouvre
  la fiche de la séance, carte faite, arrêtée ou retirée sur la même plaque et à la même place (lot 14e), texte au-dessus de la couverture, carte retirée ou décalée : « Remettre » en contour à la place du bouton qu'elle avait, crayon et ligne de matériel au même endroit (rien ne bouge), « Modifier » → « Remettre aujourd'hui » aussi (lot 14f) ; « Reporter à demain » proposé même si demain porte déjà une séance (même semaine, 48 h jambes gardées), puis le premier jour libre, note par le carnet rond en haut à droite. Sous la carte : « Aussi au
  programme » et « Petits plus » en rangées à contour (`DayRow`, icône, titre sur deux lignes au
  plus, ligne « durée » ; séance avec étapes : ▶ → sa fiche, puis « Fait » une fois faite, retap pour
  défaire ; activité ou séance sans étape : bascule « Fait »), pause en rangée (`PauseLine`, titre de
  la séance `quick`, « durée · compte », ▶ → sa fiche avec « Fait »).
- **Carte du jour (2026-12-21) l'emporte sur les lignes Accueil, lot 20 et lot 21 pour la carte** : état en pilule à côté du surtitre (icône + mot ; Faite / Arrêtée / En cours en contour de couleur de statut, seule exception aux `--status-*` hors messages ; les autres neutres ; prévue sans pilule) ; carte pas faite = papier à 60 % (`--card-off`), boutons sur papier plein ; en bas une seule rangée : pilule de 40 px (« Ouvrir », « Reprendre », « Fait », « Remettre »), crayon rond, carnet rond (la note n'est plus en haut à droite). Détail : `DESIGN.md` § Cartes et jours.
- **Lot 21 l'emporte sur le lot 20 et les lignes Suivi / Programme / calendrier ci-dessus** (voir Progrès, Calendrier, Navigation) ; l'accueil porte l'icône ronde Calendrier en tête.
- **Lot 20, l'emporte sur les lignes ci-dessus** : la carte du jour s'ouvre par une flèche (pas de
  bouton plein pour une séance prévue) ; « Ajouter » (`/autre?ajout=1`) sous les rangées ; bande de la
  bande de la semaine figée (lot 21 : plus de glissement, réglage « Montrer la semaine » dans Paramètres › Affichage, `useShowWeek`, clé `accueil-semaine`, accueil seulement) ; bilan de départ non fini = sa carte remplace celle du jour, la
  séance prévue passe en rangée (`DayPanel`, `replaceCard`) ; « Imprimer » en bas de la fiche ; menu
  du lecteur sans Son ni Vibration, avec le champ de note dedans, un segment par passage sous « Série 1 sur 2 » (`SetTrack`), exercice fini gardé quand on y revient ; `StatusCard` pastel ;
  niveaux d'un test en lignes (`LevelRow`), barre de niveaux sur les cartes de Mes tests ; images
  d'un exercice ensemble ; fin « Bravo » sans compte des jours tenus ;
  carte faite avec confettis au bord ; Progrès = deux tuiles (Programme, Tests) puis le mois, sans cap
  de la semaine ni légende ; Programme montre toutes les semaines ; chrono d'un test : 5 s pour se
  placer, puis le temps monte (`ChronoMeasure`) ; test noté par côté (`SidesInput`) ; séance à tours :
  liste du tour ou image, au choix dans Paramètres (`useRoundsView`) ; Notes = une carte par jour repliée
  sauf la plus récente (`?jour=` en ouvre une autre), puces « Toutes » / « Réponses du coach », « + » en
  haut ; signe du coach (`CoachBadge`) partout ; page d'un jour : une ligne « Le coach a répondu » vers
  Notes ; Séances : tri au choix retenu (`useSeanceOrder`), catalogue filtré par partie du corps
  (`BodySheet`).
- **Navigation du bas** (lots 14a, 17a, 20, `BottomNav`) : Accueil / Séances / Progrès (`/suivi`) / Paramètres, sur les seules
  pages de premier niveau (`/`, `/exercices`, `/suivi`, `/parametres`), jamais sur un écran immersif.
  « Séances » (`/exercices`, lots 14b, 15, 17a) = grille illustrée des séances (`SeanceTile`, puces de
  type, favorites d'abord avec une étoile) et catalogue du bundle replié par type → fiche d'exercice
  en lecture seule (`/exercice/:slug`) ; `/seances` y redirige.
  `/parametres` (lot 14d) : un seul écran en groupes — Téléphone (importer, exporter → Données), Séance (son, vibration, minuteur, ajuster, conseils), Affichage (thème, « Montrer la semaine »), Impression (fiches séance, calendrier du mois, fiche du jour, bouton « Imprimer » sur chaque jour en option). Pas d'en-tête d'appli ; la version se lit dans
  Paramètres.
- **Studio** (lot 22, `StudioShell`) : rubriques Séances · Programme · Moi, trois colonnes réglables
  (liste, ce qu'on modifie, ce qu'on ajoute). Séance en lignes, réglages dans la ligne, le reste dans
  « … » ; « Ajouter un exercice » à droite ; brouillons gardés d'une note à l'autre, rien d'écrit avant
  « Enregistrer ». Programme = semaine type × durée, plus « Ajouts et modifications » (les `blocks[]` et
  `changes[]` de la note ne changent pas). Moi = `data/profil/`, tests, consignes ; jamais de texte du
  profil dans une URL, `localStorage`, un message d'erreur ou la console ; `data/profil/pieces/` jamais
  servi. Idées du coach dans l'éditeur (`IdeesDesk`) : « Je prends », « Garder pour plus tard »,
  « Non merci ». « Envoyer au téléphone » compile et envoie. Détail : `docs/studio.md`. Lot 19g :
  entrée « Tests » (`/studio/tests`) — liste des repères par partie puis « En pause », éditeur
  (libellé, question, partie, type figé après création, comment faire, ce que ça change, gestes,
  rythme, ordre, bilan de départ, pause, paliers avec image du catalogue), aperçu du test,
  « Dupliquer » et « Supprimer » (refusé si une séance ou un programme cite le repère). Sur un
  repère existant, les paliers d'origine ne se retirent ni ne se réordonnent (ajout à la fin et
  retouche de texte seulement : garde de renumérotation) ; `objectifs` en lecture seule.
- **Lot 23, l'emporte sur le lot 22** : rubriques Moi · Programme · Séances · Idées ; `/studio/profil` = vue
  d'ensemble (`MoiHome`) ; colonne de droite en onglets (`RightColumn` : travail, Références, Claude) ;
  « Cette séance travaille » (`SeanceBalance`, `app/domain/coverage.ts`) ; objectif en tête du programme
  avec ceux de Moi (`GoalsLine`). Chat (`app/node/studio-claude.ts`, `POST /api/studio/claude`) : lecture
  seule, n'écrit jamais ; profil et santé lus seulement si « Avec mon profil et ma santé » est coché ;
  `data/profil/pieces/` jamais.
- **Lot 24, l'emporte sur les lots 14 à 23** : studio, on lit d'abord et on règle au toucher (dose en
  texte → − / + à la même place, une rangée choisie, « Remplacer » / « Retirer » dans « … ») ; séances en
  « Dans le programme / Autres / Anciennes » (`app/domain/seance-use.ts`) ; programme = semaine type,
  puis « Évolution » (une ligne par semaine), le reste replié avec son résumé (`blocks[]` et `changes[]`
  inchangés). Téléphone : carte du jour, rangées `daily`, puis repli fermé « En plus, si tu veux · n »
  (`app/domain/hub-split.ts`, aujourd'hui seulement ; une séance en cours jamais cachée) ; « Autres
  séances · n » ; réglage « Voix » coupé par défaut, voix française locale seulement (`useVoice`) ;
  rappel par fichier `.ics` (pas de notification programmée possible sans serveur).
- **Lot 25a, l'emporte sur les lots 22 à 24 pour le programme** : rubriques Profil · Objectifs · Plan ·
  Séances (« Idées du coach » dans le menu « … ») ; page Plan (`/studio/plan/<slug>`, `PlanPage`) : une ligne par jour, une colonne par
  semaine (`app/domain/plan-grid.ts`, écriture par `week-type.ts` et `plan-choices.ts`), volet à droite,
  enregistrement seul (600 ms, « Annuler » 8 s). « À regarder » (`plan-alerts.ts`) : règles de
  `data/profil/regles.md` et règles du projet, avec leur origine ; prévient, ne bloque ni ne corrige
  jamais seul ; « C'est voulu » = `voulu` dans la note. `objectifs` du plan (`cibles`) et `voulu` jamais
  dans le bundle. Rien ne bouge d'un état à l'autre : `pnpm captures --sauts --demo --studio`. L'ancien
  éditeur de programme reste derrière « Tous les réglages › ».
- **Lot 25b, l'emporte sur les lots 22 à 25a pour ces pages** : rubriques Profil · Objectifs · Plan · Calendrier ·
  Séances · Exercices ; pages entières (`SeancesPage`, `SeancePage`, `ExercisesPage`, `ExercisePage`, `CalendarPage`),
  lecture d'abord, un volet au toucher, enregistrement seul ; anciens éditeurs sous `/reglages`. La dose d'une
  séance du plan se change dans Plan. Calendrier = dates réelles, fait et décalé, jamais la construction du plan ;
  ses gestes vont dans `data/journal/` (`app/node/studio-journal.ts`), pas sur le téléphone.
- **Lot 25d, l'emporte sur les lots 22 à 25b pour ces pages** : Profil (`/studio/profil`, `ProfilPage`) lit et
  écrit `data/profil/fiche.md` (`app/domain/fiche.ts`, `useFiche`) : lecture d'abord, volet au crayon avec « Enregistrer » /
  « Annuler » (rien d'écrit avant), annuler / rétablir dans l'en-tête, `/studio/moi` y redirige ; résumé à tenir en phase avec les notes du profil. Courbe du poids aussi
  dans Objectifs. Objectifs (`/studio/objectifs/<n>`, `ObjectifsPage`, `app/domain/objectif-view.ts`) : où on en est,
  chemin, exercices, jours du plan. Le numéro est le rang affiché : jamais l'id dans l'adresse. Champs
  facultatifs de `objectifs.md` dans `docs/studio.md`. Matériel : volet de Profil, écrit dans
  `data/profil/materiel.md` (plus dans la fiche). Tests (`/studio/tests`) et édition des objectifs
  (`/studio/objectifs/modifier`) sous la rubrique Objectifs ; « Mes consignes » dans « … ». `/studio/profil/notes`
  n'existe plus : contexte, historique et avis entiers s'écrivent dans Obsidian ou avec le coach (lot 25e).
- **Lot 25f** : annuler / rétablir dans l'en-tête (`HistoryButtons`, `app/web/studio/history.ts`), Ctrl+Z et Ctrl+Maj+Z, sur
  Plan, Séance, Exercice et Profil (matériel compris), même après l'enregistrement automatique ; rien n'est gardé après un
  rechargement. Une étape remise retrouve ses doses du plan (`giveBack`, `seance-drafts.ts`), jamais par-dessus un plan changé depuis.
- **Lot 26, l'emporte sur le lot 14d pour Paramètres › Téléphone** : une carte (`DataPanel`), une ligne « Données » (« Importer »,
  qui lit seulement) et une ligne « Journal » (« Exporter », qui écrit seulement), chacune avec sa date et sa réponse en `StatusPill`
  à une place réservée ; le reste sous « Autres actions ». L'ouverture de l'appli, le retour au premier plan et l'arrivée sur Paramètres font les deux seuls (`useSync().auto`), si l'accès au dossier est déjà donné.
  La place réservée n'est jamais vide quand un dossier peut être choisi : à jour, à importer, à exporter, ou « Pas encore vérifié » (accès non donné : rien n'a été comparé, ne jamais dire « à jour »).
  Pesée : date et heure sur une ligne, case « À jeun » (`time`, `fasting` au relevé). Footing : parcours connus en tuiles
  avec leur tracé, ou une autre distance (`distanceKm`, `parcours` au journal) ; page `/studio/parcours`, une seule note
  `data/parcours/footing.md` (`app/domain/parcours.ts`), carte derrière en option, tracé toujours visible. Un vrai nom de
  lieu, un tracé ou une carte ne sort jamais de `data/` (sauf le bundle).
- **Lot 27, l'emporte sur le lot 25d pour les endroits** : `endroits[].notes[]` de `fiche.md` = `{du, au, texte?, tendance?, intensite?}`
  (`app/domain/endroit-notes.ts`). Profil : douze derniers mois en semaines (toucher une semaine montre ses notes),
  notes et avis repliables, trois derniers puis « Toutes les notes ». Téléphone : la note du jour (Accueil, Notes) peut viser un
  endroit (sens, intensité ; `kind: endroit` au journal), lue seule au studio. **Une seule échelle de douleur, 0 à 10**
  (`app/domain/pain.ts`, `PainScale`) : mots de la HAS (aucune, faible, modérée, intense, insupportable).
- **Lot 28, l'emporte sur les lots 19d et 20 pour le lecteur** : ••• puis ⓘ en haut à droite ; image dans toute la place
  libre, retournée selon le côté (`side: {word?, shown?}` de l'exercice) ; pilules G / D par passage (`SetTrack`), côté en
  toutes lettres ; fiche ⓘ en encadrés (`ExerciseGuide`, met en pause, sans note) ; note plein écran (`PlayerNote`) ;
  douleur par curseur (`PainScale`) ; « Refaire » garde le premier passage et note le second en plus (`redone`) ; temps
  pour se placer pris sur le repos (`splitRest`) ; `caution` en bandeau au-dessus du panneau.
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
