# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **État : lots 1 à 12b faits (le lot 11 en sept : 11a à 11g)** (formats de données, compilation en bundle, migration, garde anti-fuite ;
> PWA téléphone : import, séance et minuteur, journal, export ; studio : éditeurs catalogue, séance, programme ; échange `send` / `pull` / `share`, `backup` ; impression : fiches séance et calendrier mensuel, `pnpm pdf` ; coach : propositions, vue Propositions du studio, vérifications de règles, skills `coach` et `import-vault` ; lot 7a : conseils ancrés au téléphone, vue Conseils, mode conseil du coach ; lot 7b : skill `catalogue`, commande `exo:image` ; lot 7c : skill `savoir`, liste blanche des sources vérifiée par `coach:check` ; lot 8 : dette, mineurs différés des lots 1, 3 et 7a ; lot 9 : postures à fond transparent, `postures:reprise` ; lot 10b : imprévu (décaler, séance légère, repos), `light` au studio ; lot 10c : accueil « ce qui compte » (objectif, clés de la semaine, jours tenus semaine et mois, bilan de fin, imprévu d'une clé passée) ; lot 10d : accueil simple, le reste sous « Plus », vue Programme à l'avance, plus de barre du bas ; lot 10e : mode revue du coach (`pnpm coach:revue`), mode séance légère (`variantOf`, vérifiée par `coach:check`) ; lot 10f : studio simplifié (accueil « cette semaine », grille compacte avec clé, propositions traitées repliées, bibliothèque des séances en groupes, éditeurs découpés) ; lot 10a : écran de séance « Studio calme », un seul thème aux encres franches (sombre / clair), essais repoussés à la revue finale sur ordinateur ; lot 11a : direction visuelle A « Terre », jetons OKLCH du thème, police unique Atkinson Hyperlegible Next, icônes de type, `PRODUCT.md` et `DESIGN.md` ; lot 11b : accueil en une carte, un seul bouton plein, « Pas aujourd'hui » sans question, « Autre chose » (version courte, récents et favoris, activités), notes, pause bureau « Fait » sans minuteur, pied Programme / Séances, vues `/autre` et `/seances` ; lot 11c : séance en cours — en-tête ⓘ / ☰, « Passer » en un tap avec bandeau « Annuler » / « Note », note d'exercice, repos ±15 s, ajuster « Cette fois » / « Les prochaines fois aussi », arrêter puis reprendre, fin sans écran, séance finie ou d'hier écrite seule ; lot 11d : calendrier Mois / Liste, page d'un jour (passé, à venir, hors programme), détail d'une entrée, Journal retiré, « Copier en lignes » dans Données, page Programme refaite ; lot 11e : retour selon l'historique (`ViewHeader`), titre de mois à la bonne semaine, vue Mois / Liste mémorisée, jour à activité (ajouter en plus ou « À la place de »), grand écran en colonne posée avec survol, page Programme titrée avec règles repliées ; lot 11f : PDF refaits — fiche du jour (une page A4 portrait par jour de la semaine, grille de cartes nom / posture / dose, accent seulement sur le filet d'en-tête), fiches séance et calendrier sans numéros de phase ni nom de programme, pied de sécurité sur les trois, un fichier par jour dans `pnpm pdf`, lien « Imprimer la fiche » à la page d'un jour et « Jours » dans Données ; lot 11g : studio refait — mise en page commune liste / détail + aperçu téléphone, accueil « À relire / Cette semaine / Téléphone », éditeur de séance en lignes avec barre Modifié et aperçu, relecture de proposition dans l'éditeur, détour vers l'exercice, programme grille en tête + panneau du jour ; dette 2 : restes 11b–11g (état du bundle, brouillon de séance, mise en page du studio, calendrier, lecteur, « Fait » d'activité, hauteur de la fiche du jour). dette 3 : séance arrêtée ne tient pas le jour (« Je l'ai faite » sur une séance arrêtée), pause en quittant le lecteur, retour après la fin, brouillons et date du studio, constantes et tests de l'impression. lot 12a : sources d'exercices (`pnpm source:add` vidéo / page / PDF / images vers `data/sources/`, `pnpm source:index`, fiche par source, états brute → lue → triee), skill `sources`, skill `catalogue` depuis une fiche, types d'exercice `cardio` et `equilibre`. lot 12b : objectifs du profil (`data/profil/objectifs.md`, vérifiés par `coach:check`), propositions de programme (`kind: programme`, complet ou suite) avec contrôles croisés, relecture et acceptation dans l'éditeur de programme du studio, mode programme du skill `coach`. lot 13a : navigation et rôles — plus d'en-tête d'appli, date de l'accueil → calendrier, titre de la carte tapable (plus de « Voir »), « Pas aujourd'hui » en contour, « Autre chose » en lien, rangées `DayRow` (« Aussi aujourd'hui », « Chaque jour », bascule « Fait » avec « Annuler »), `PauseLine`, pied Programme / Séances / Paramètres, menu `/parametres` (Données, Réglages, Impression), séance `daily` (« Chaque jour », exclusive avec `quick`, à l'accueil, au jour et sur la fiche du jour imprimée), type `bureau` libellé « Pause », icône de mobilité `Rotate3d`, séance sans type = point vide, « Imprimer » en bouton à contour, rôles lien / action / information dans `DESIGN.md`. lot 13b : fiche séance et calendrier — « Ajuster » compact et vignettes alignées, « Favori » au contour franc, « Imprimer » une seule séance depuis sa fiche (`?seance=`, « Rien à imprimer pour cette séance. »), liste du calendrier dans l'ordre « Aujourd'hui » / « À venir » / « Fait » avec « Voir la suite » après 7 lignes, bande de la semaine à la page d'un jour (jour affiché en contour épais, aujourd'hui → accueil, sans empiler l'historique), titre d'une carte retirée ou décalée en texte atténué (plus de barre), titre d'écran au palier Headline, bouton plein désactivé au contour franc, lignes « Aussi ce jour-là » au titre tapable (plus de « Voir »), pied de l'accueil vide collé en bas. lot 14a : fondations visuelles et accueil — couvertures de séance au lavis sur plaque papier, navigation du bas Accueil / Exercices / Paramètres (plus de pied de liens), bande de la semaine en tuiles, en-tête de l'accueil avec bouton « Calendrier », carte du jour illustrée, rangées à contour avec durée, icônes `Coffee` (pause) et `Sunrise` (mobilité de chaque jour). lot 14b : parcours — « Commencer » et ▶ ouvrent la fiche de la séance (lancée de là), un seul « Modifier » ⇄ en feuille (« Reporter à demain », « Changer de séance », « Pas aujourd'hui »), « Déjà fait » sur la fiche d'une pause ou d'une séance de chaque jour, page d'un jour en lecture (`?jour=`), « Ajuster » derrière le réglage « Ajuster les doses sur le téléphone », fiche séance illustrée (couverture, contrôles ronds, tuiles durée / exercices / matériel), page « Exercices » (programme, grille illustrée des séances, catalogue replié par type) et fiche d'exercice `/exercice/:slug`, carte faite sur surface (plus inversée), bouton plein sur plaque à la paire d'accent du clair. lot 14c : lecteur — en-tête ⓘ / « Phase · n / N » / ☰, posture sur plaque à hauteur souple, nom + une consigne, minuteur en grands chiffres avec fine barre (réglage « Minuteur : Chiffres / Anneau »), un bouton plein et trois actions de texte « Retour » · « Pause » / « Refaire » · « Passer », carte « Ensuite » au repos, « Ajuster la dose » du menu derrière le réglage, « Exercice précédent » sorti du menu ; lot 14d : calendrier en une seule page (mois ‹ ›, grille en tuiles, « À venir », « Fait », ligne de régularité, « Voir le programme » ; plus de Mois / Liste), paramètres en un seul écran en groupes (Téléphone, Séance, Affichage, Impression ; `/parametres/reglages` et `/parametres/impression` y ramènent), bouton retour unique (`BackButton`), titres de section en petites capitales (`section-label`), vignette d'exercice (`ExoThumb`), bandeau « Annuler » collé au-dessus de la navigation, « Autre chose », Programme, détail d'une entrée, feuille d'activité et aperçu du studio alignés sur le reste. lot 14e : décisions après relecture — carte du jour au même squelette dans tous les états (plaque, couverture agrandie et coupée, une rangée d'actions de 48 px, bouton plein orange `--plate-action`), section « Chaque jour » renommée « Bonus » (`DAILY_LABEL`), cap de la semaine en tête du calendrier (`WeekCap`), rangée « Suivi » dans Exercices, postures à l'encre avec flèches rouille (`pnpm postures:encre`), captures sombres par défaut (`--clair` en plus), aperçu d'impression sur feuille blanche. lot 14f : texte de la carte du jour au-dessus de la couverture (pleine largeur), « Modifier » ⇄ seul bouton pour changer d'avis dans tous les états (reporter, changer, « Remettre aujourd'hui », « Marquer non faite » ; `app/domain/modify.ts`), « Imprimer » à la page d'un jour en option (Paramètres → Impression), `pnpm backup` sans réglage, Figma rangé (écrans tels que codés, archive), puis écrans refaits en calques avec les composants (sombre et clair, captures gardées à côté). lot 15 : retours d'usage — jour passé (« Faite / Pas faite / Autre chose »), carte postale des jours libres, « Petits plus » et « Aussi au programme », lecteur refait (posture à hauteur fixe, série et côté en pastilles, notes de la séance au menu), sons synthétisés, fête de fin de séance, calendrier compact, Paramètres sur place et « Synchroniser » par dossier, repères (`data/reperes/`, un petit test par semaine et ses paliers), documents de vote (`pnpm retours`, skill `retours`). lot 15, retours du 2026-12-13 : carte du jour à hauteur unique, état en étiquette à côté de « Séance du jour », carnet de note en icône (point = note écrite), « Remplace » + titre barré, « Modifier » sur une séance arrêtée (le choix fait après l'arrêt l'emporte), toute la carte ouvre la fiche, retour rond partout. Retours du 2026-12-14 : retour discret dans un en-tête simple (plein seulement sur une illustration), semaine et calendrier à la largeur des cartes, feuilles à saisie avec « Annuler » et l'action sur une rangée (`SheetActions`), fin de séance sans bouton « Note » (lot 19e), lien « Noter un autre repère » à l'accueil, export du journal dans le dossier de synchronisation s'il est choisi. lot 16a : geste, muscles et articulations au catalogue (champs facultatifs, listes fermées dans `app/domain/schema.ts`, libellés dans `app/domain/body.ts`), dans le bundle, l'éditeur d'exercice et le skill `catalogue`. lot 16b : les trois champs remplis sur tout le catalogue (tableaux et conventions dans `data/travail/zones/`) ; lot 16c : séries de renfo par geste et par jour (`app/domain/coverage.ts`), tableau « Séries par geste » à la page Programme du studio, muscles et articulations en texte sur la fiche d'exercice du téléphone, ligne « Prévu par semaine » de `coach:revue`, silhouette face / dos des muscles (`BodyMap`, dessin dans `app/web/lib/body-map.ts`) sur la fiche d'exercice et sous le tableau du studio. lot 16d : les repères servent au coach — champs `decides`, `movements`, `objectifs` (ce dernier jamais dans le bundle, vérifié par `coach:check`), état des tests et objectifs sans repère à la fin de `coach:revue` (`app/domain/repere-facts.ts`), partie « Repères » dans chaque proposition, « Ce que ça change » sur la carte le jour du relevé. lot 17a : Suivi et notes — onglets Accueil / Séances / Suivi / Paramètres, page `/suivi` (cap de la semaine, mois, rangées Programme / Mes tests / Mes notes ; `/calendrier`, `/reperes`, `/journal` y redirigent), un seul compte de jours tenus (semaine : tenus sur prévus ; mois : tenus seuls), entrée de journal `note` (note du jour, sans imprévu) et page Mes notes, effacement propagé (`removed`) pour `note` et `releve`, Mes tests par partie (`/suivi/tests`, fiche `/suivi/tests/:slug`), saisie illustrée avec date modifiable, correction et effacement, champs `part`, `question`, `images` des repères, test de la semaine ouvert depuis l'accueil. lot 17b : bilan — séance dont les étapes portent `repere: <slug>` (exclusif avec `slug`), une étape de test par écran dans le lecteur (`BilanStep`, choix en vignettes, chiffre, chrono, mesure ; « Je passe » sans bandeau « Annuler »), fin de bilan (`BilanEnd`), tests du programme (`tests`, deux par semaine au plus, un par jour, « Prochain bilan » dans Mes tests), réponses du coach (`data/reponses/`, `reponses.json` dans le bundle, « Réponse du coach » sous une note, « Avant ta modification » si la note a changé, vérifiées par `coach:check`, « Notes sans réponse » dans `coach:revue`), skill `coach` mode réponses ; démo : séance `bilan-demo` au dernier samedi du programme. lot 18 : bilan de départ (`/suivi/depart`) — repères `depart`, d'abord déclarés (version et combien sur une échelle d'images, « Jamais essayé », « Je ne sais pas »), puis essais après la séance d'échauffement `depart: true`, rangée « Bilan de départ » à l'accueil (carte `DepartCard` sans programme), pas de test de la semaine avant, niveaux dans Mes tests, lignes « Bilan de départ » et « Niveau par geste » de `coach:revue`. lot 19 : cohérence — vocabulaire unique (« Fait », « Passer », « Autre chose », « ‹ Précédent » `PrevButton`, garde `vocabulaire.test.ts`), lecteur refait au gabarit fixe d'après Figma (plaque toujours réservée, panneau `--player-panel`, chiffre à taille unique, un seul rond Play / Pause, plus d'anneau ni de réglage « Minuteur »), sauts mesurés par `pnpm captures --sauts` (lecteur seul), champ −/+ aligné, départ en grille de 2, statuts en couleurs standard (`--status-*`, `StatusCard`) dans Données, carte arrêtée teintée, fin de séance en carte postale, Autre chose en grille, éditeur de tests au studio (`/studio/tests`), renumérotation des paliers (`renumbers`), Figma à jour. Ordre de mise en ligne : publier l'appli, l'ouvrir une fois, puis envoyer le bundle. L'architecture ci-dessous reste celle prévue par le design.
>
> **Fait (après 12b) : apprentissage des sources**, travail de contenu sans code (skills `sources`,
> `catalogue`, puis `coach` mode programme). Catalogue, postures et programme faits (2026-12-09).
> Plan et état dans `data/travail/` (`.specs/01_active/pwa/apprentissage-sources.md`).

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
  lisent les notes et **proposent** ; l'utilisateur **décide**. Aucune IA, aucune clé dans l'appli.
- La **source** de tout est en notes Markdown (+ PNG), lisibles dans Obsidian ; l'appli les
  **compile** en `bundle.zip` pour le téléphone.
- Le vault `secondbrain` ne porte qu'une note de lien vers ce studio.
- Design de référence : `.specs/01_active/pwa/design.md` (le v1 du 2026-11-25 est gardé à côté pour
  le comportement du minuteur, le journal et le PDF).
- Le travail est découpé en lots, un plan par lot (voir le design, § Lots) : onze livrés, plus 12a, 12b, 13a, 13b et 14a à 14f (le lot 12 est en cours) (le lot 7 en trois morceaux : 7a, 7b, 7c ; le lot 10 en six : 10a à 10f ; le lot 11 en sept : 11a à 11g).

## Commandes

Existent : `dev`, `build`, `preview`, `compile`, `migrate`, `exo:publish`, `exo:image`, `exo:generer`, `postures:reprise`, `postures:encre`, `covers:detour`, `covers:lavis`, `leak-guard`, `captures`, `figma:tokens`, `figma:diff`, `coach:check`, `coach:revue`, `source:add`, `source:index`, `send`, `pull`, `share`, `backup`, `pdf`, `retours`, `test`, `typecheck`, `lint`,
`format`. Les autres sont **(prévu)**.

| Commande                    | Rôle                                                                |
| --------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                  | Appli + studio en local sur 127.0.0.1 (dev seulement)              |
| `pnpm build`                | Typecheck puis build de la PWA (GitHub Pages)                       |
| `pnpm preview`              | Sert le build localement                                            |
| `pnpm compile`              | Valide les notes, écrit `data/build/bundle.zip`                     |
| `pnpm migrate <dossier>`    | Migration unique depuis les scripts du vault (refuse si déjà fait)  |
| `pnpm exo:publish <slug>`   | Publie un exercice : `data/catalogue/` → `catalogue/`               |
| `pnpm exo:image <png> <slug> [--posture <n>] [--couleur]` | Posture sur fond transparent, recadrée, 768 px → `catalogue/` ou `data/catalogue/` |
| `pnpm exo:generer <liste\|envoyer\|suivre\|poser\|refaire\|depenses>` | Postures du suivi générées par l'API Gemini (lot ou direct, `--oui` pour payer), planche, pose |
| `pnpm postures:reprise [--ecrire]` | Détoure toutes les postures existantes (mode couleur), à sec par défaut |
| `pnpm postures:encre [image.png …] [--fleche x,y,l,h] [--efface x,y,l,h] [--ecrire]` | Postures en couleur → encre, flèches rouges ou orange en rouille (`--fleche` / `--efface` : corriger une image, refaite depuis l'original) ; à sec par défaut, originaux gardés dans `data/archives/postures-couleur/` |
| `pnpm covers:detour <dossier> [--gap 6]` | Couvertures en trait → PNG transparents (`transparent/` aplats gardés, `transparent-traits/` traits seuls), via `uv` (`tools/covers-detour.py`) |
| `pnpm covers:lavis <dossier> [nom …]` | Couvertures au lavis → PNG transparents teintés `-creme` (fond sombre) et `-encre` (fond clair ou plaque papier) dans `<dossier>/teinte/` |
| `pnpm leak-guard`           | Garde anti-fuite (aussi en pre-commit)                              |
| `pnpm captures [--demo] [--clair] [--rapide] [--sauts]` | Captures sombres (clair en plus avec `--clair`, téléphone 360×640 seul avec `--rapide`) × 360×640 / 412×915 / 1440×900 → `data/captures/` (skill `captures`) ; `--sauts` (démo seulement) : zones du lecteur et de la saisie de test mesurées d'un état à l'autre → `rapport.md` + `sauts.json`, pas de PNG |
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

- **Catalogue** : une note par exercice — frontmatter `name`, `type`, `zones[]`, `movement?` (geste, renfo seulement), `muscles?` `{principal, aide}`, `joints?` (listes fermées, lot 16a), `equipment[]`, `place?`, `dose` par défaut,
  `postures[]` (image + libellé), `gaps[]?` (écarts de forme, en puces dans la note d'exercice ; écrits dans la note, pas de champ au journal), `private` ; cues = liste en tête du corps de la note.
  **Règle de partage** : la note décrit l'exercice pour n'importe qui ; tout ce qui parle de
  l'utilisateur (son dosage, son palier, statuts, avis de soignant, douleur) vit dans `data/`.
  `private: true` → note et PNG sous `data/catalogue/`. Supprimer un exercice utilisé : refusé.
- **Séance** (`data/seances/<slug>.md`) : `phases[] → steps[]`. Étape = `id` **stable**, `slug` ou
  texte seul, `label`, `detail`, `dose` `{sets?, reps?, hold?, rest?, side?, duration?}`, `days?`,
  `status?` (`paused` | `caution`) ; `repere: <slug>` à la place de `slug` = étape de test (séance « bilan », lot 17b) ; `quick: true` sur une séance = accès rapide (ex. Bureau) ; `depart: true` = échauffement du bilan de départ (une seule, ni `quick` ni `daily`, sans étape `repere:`, jamais citée par un programme) ; `daily: true` = section « Petits plus » (montrée
  chaque jour à l'accueil et à la page du jour, sauf si elle est l'élément principal ; exclusive avec
  `quick`, la compilation refuse les deux ; `type` conseillé).
  **`detail` = texte affiché ; `dose` ne sert qu'au minuteur.**
- **Programme** (`data/programmes/`) : `start`, `weeks`, `goal`, `rules[]`, `tests?` (test prévu un jour donné, 2 par semaine au plus, 1 par jour, lot 17b), `blocks[]`. Bloc = une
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
  `paliers`, `every`, `status?: paused`, `decides?` (ce que le résultat change), `movements?`, `objectifs?` (ids du profil, pour le coach seulement), `depart?` (bilan de départ, lot 18), `amount?` (`fois` | `secondes`, avec une version) et `debut?` (version proposée d'abord) pour `palier` ; relevé au journal (`kind: releve`, `mode?` : `declare` | `inconnu` | `passe` au départ, un déclaré n'est jamais un palier atteint), un test proposé par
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
  (`/studio/propositions/<note>/programme`), Accepter bloqué tant qu'une séance citée ne l'est pas.
- **Compilation** : notes → `bundle.zip` `{manifest.json, exos.json, seances.json, programme.json,
  conseils.json, reponses.json, postures/}`. Le profil n'y entre jamais.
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
  une séance hors `quick` (des pauses bureau déclarées ne tiennent pas un jour) ; activités non guidées (vélo, marche, karaté) = cochées « Fait ». Un seul compte (`app/domain/held.ts`, `heldWeek` / `heldMonth`) pour Suivi, la fin de séance et `coach:revue` : la **semaine** dit « tenus sur prévus » (prévus = éléments principaux effectifs ; une séance décalée compte au jour d'arrivée, « Pas aujourd'hui » sort des prévus ; les autres jours tenus sont « en plus »), le **mois** dit seulement « n jours tenus » ; jamais de série ni de badge.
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
| `figma` (existe) | parité Figma ↔ code : vérifier (jetons, écrans côte à côte), implementer (Figma → code), repliquer (code → Figma) ; tables `design/figma-map.json` et `design/figma-token-map.json`, clé du fichier dans `data/figma.json` (gitignoré). Lot 19h : jetons de statut, d'articulation, de panneau et de plaque d'arrêt en variables Figma (`figma:diff` à 0) ; composants carte de statut, « Précédent », champ −/+, actions de feuille, tuiles d'échelle, « Autre chose » et case du programme ; lecteur au gabarit fixe (5 états × 2 thèmes) et fin de séance, carte arrêtée, Autre chose, Programme, fiche d'exercice, Données en calques, à côté des anciens cadres (jamais de suppression) ; bilan, départ et saisie de test non dessinés |

Les skills décrivent une méthode ; ils ne contiennent jamais un fait du profil.

## Compétences attendues

### Design (mobile + impression)

- **Direction** (lot 11a) : A « Terre », tons de terre chauds, un accent (abricot / rouille),
  « fait » par inversion, jamais de vert de réussite ni de rouge d'échec, un seul bouton plein
  par écran. Cadre produit : `PRODUCT.md` ; système visuel (jetons, typo, icônes, postures,
  mouvement) : `DESIGN.md`. Jetons dans `app/web/style.css`, contrastes vérifiés par
  `app/web/style.contrast.test.ts`.
- **Statuts et états** (lot 19e) : `--status-*` et `StatusCard` pour les messages de système (import, saisie, avertissement) ; « fait » reste une inversion, jamais de série ni de badge. Carte du jour arrêtée teintée (`plate-pause`), fin de séance sans bouton « Note », Autre chose en grille de 3, Programme en grille semaines × jours, fiche d'exercice avec silhouette puis une liste.
- **Écran de séance** (lot 19d) : gabarit fixe, mêmes zones d'un état à l'autre (`pnpm captures --sauts --demo` : 0 écart). En-tête « Phase · n / N » et frise ; plaque papier à hauteur fixe toujours réservée (icône du type sans posture), ⓘ dessus ; nom une ligne + dose en pastille ; panneau sombre (`--player-panel`) avec chiffre à police unique, fine barre, pastilles série et côté réservées ; « ‹ Précédent » · rond 72 px Play / Pause / Fait · « Passer » ; menu ⋮ (« Refaire », « Ajuster la dose » avec le réglage) ; au repos « −15 s » / « +15 s » et carte « Ensuite » ; avertissement `caution` dans le pied, jamais rogné. Plus d'anneau ni de réglage « Minuteur ». Mode sombre. Wake Lock, vibration + bip.
- **Fiche séance** (lot 14b) : couverture sur plaque papier avec contrôles ronds de 48 px (retour,
  « Imprimer » cette seule séance, « Favori »), titre, tuiles durée / exercices / matériel, bouton
  plein « Commencer » collant (la séance part d'ici) ; « Fait » en contour pour une pause ou
  une séance secondaire / « Petits plus » d'aujourd'hui (bandeau « Annuler » 6 s à l'accueil) ;
  sans couverture, en-tête simple à boutons en contour ; ouverte d'un autre jour (`?jour=` ou
  `?date=`), pas de « Commencer » ;
  une rangée par étape, « Ajuster » (seulement si le réglage « Ajuster les doses sur le
  téléphone » est coché, décoché par défaut) compact aligné sur le nom, vignettes alignées (la place d'une
  posture est gardée si une étape de la séance en a une).
- **Suivi** (lot 17a, `/suivi`, ex-Calendrier) : cap de la semaine (« 3 jours tenus sur 4 prévus », un
  segment par jour prévu, « Et n jours en plus »), titre du mois à gauche avec « n jours tenus » (tous,
  sans « sur »), ‹ › à droite (`?mois=AAAA-MM`), grille en tuiles (aujourd'hui en tuile inversée, jours
  hors du mois atténués, marque d'état par jour), légende, puis trois rangées : Programme, Mes tests
  (« Cette semaine : … »), Mes notes. Plus de listes « À venir » / « Fait » ni de ligne de régularité
  (jamais de série ni de badge). **Mes tests** (`/suivi/tests`) : « Cette semaine » avec « Noter », puis
  Force / Gestes / Souplesse / Mesures, « En pause » ; fiche `/suivi/tests/:slug` (image du résultat, paliers,
  « Ce que ça change », historique corrigeable, « Noter »). **Mes notes** (`/suivi/notes`) : toutes les notes,
  « Noter pour aujourd'hui ».
- **Page d'un jour** : bande de la semaine en tête (jour affiché en contour épais, aujourd'hui en
  contour franc ; toucher un jour remplace la page, aujourd'hui ramène à l'accueil). Lot 14b : en
  lecture (ni « Commencer » ni ▶), libellé « Jour passé » / « Jour à venir », « Modifier » en feuille. « Imprimer » seulement si le réglage est coché (lot 14f).
- **Accueil** (lot 14a) : en-tête « Aujourd'hui » + date au palier Headline (sans soulignement, sur
  une ligne : mois abrégé si elle est longue, `headDate`) (plus de bouton « Calendrier » : l'onglet Suivi le remplace) ; bande de la
  semaine en tuiles (numéro, jour, marque d'état ; jour tapable → page du jour) ; carte du jour
  illustrée (surtitre « Séance du jour » + étiquette d'état, toute la carte → fiche de la séance, « durée · matériel », couverture au
  lavis à droite sur plaque papier, agrandie et coupée par le bord, `app/web/lib/covers.ts`), un seul bouton plein (« Commencer »,
  « C'est fait », « Reprendre »), bouton ⇄ « Modifier » → feuille `ModifySheet` (« Reporter à demain », « Changer
  de séance » → `/autre`, « Pas aujourd'hui » sans question ; aucun choix plein), « Commencer » ouvre
  la fiche de la séance, carte faite, arrêtée ou retirée sur la même plaque et à la même place (lot 14e), texte au-dessus de la couverture, carte retirée ou décalée : « Modifier » → « Remettre aujourd'hui » (lot 14f), note par le carnet rond en haut à droite. Sous la carte : « Aussi au
  programme » et « Petits plus » en rangées à contour (`DayRow`, icône, titre sur deux lignes au
  plus, ligne « durée » ; séance avec étapes : ▶ → sa fiche, puis « Fait » une fois faite, retap pour
  défaire ; activité ou séance sans étape : bascule « Fait »), pause en rangée (`PauseLine`, titre de
  la séance `quick`, « durée · compte », ▶ → sa fiche avec « Fait »).
- **Navigation du bas** (lots 14a, 17a, `BottomNav`) : Accueil / Séances / Suivi / Paramètres, sur les seules
  pages de premier niveau (`/`, `/exercices`, `/suivi`, `/parametres`), jamais sur un écran immersif.
  « Séances » (`/exercices`, lots 14b, 15, 17a) = grille illustrée des séances (`SeanceTile`, puces de
  type, favorites d'abord avec une étoile) et catalogue du bundle replié par type → fiche d'exercice
  en lecture seule (`/exercice/:slug`) ; `/seances` y redirige.
  `/parametres` (lot 14d) : un seul écran en groupes — Téléphone (importer, exporter → Données), Séance (son, vibration, minuteur, ajuster, conseils), Affichage (thème), Impression (fiches séance, calendrier du mois, fiche du jour, bouton « Imprimer » sur chaque jour en option). Pas d'en-tête d'appli ; la version se lit dans
  Paramètres.
- **Studio** : mise en page commune (liste à gauche, fiche ou détail au centre, aperçu téléphone à
  droite) ; accueil « À relire / Cette semaine / Téléphone » ; éditeur de séance en lignes (une
  étape par ligne, barre « Modifié » avec les changements, aperçu du formulaire en cours),
  relecture d'une proposition dans l'éditeur, détour vers l'exercice et retour ; programme avec la
  grille en tête (semaines × jours, clé, changements surlignés) et le panneau du jour ;
  bibliothèque des séances (« Dans le programme », « Accès rapide », « Autres »). Lot 19g :
  entrée « Tests » (`/studio/tests`) — liste des repères par partie puis « En pause », éditeur
  (libellé, question, partie, type figé après création, comment faire, ce que ça change, gestes,
  rythme, ordre, bilan de départ, pause, paliers avec image du catalogue), aperçu du test,
  « Dupliquer » et « Supprimer » (refusé si une séance ou un programme cite le repère). Sur un
  repère existant, les paliers d'origine ne se retirent ni ne se réordonnent (ajout à la fin et
  retouche de texte seulement : garde de renumérotation) ; `objectifs` en lecture seule.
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
