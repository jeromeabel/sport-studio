# Historique des lots

Ce que chaque lot a livré, déplacé depuis `CLAUDE.md`. Le comportement actuel est décrit dans
`CLAUDE.md` ; un lot récent peut avoir remplacé ce qu'un lot plus ancien décrit ici.

- **État : lots 1 à 12b faits (le lot 11 en sept : 11a à 11g)** (formats de données, compilation en bundle, migration, garde anti-fuite ; PWA téléphone : import, séance et minuteur, journal, export ; studio : éditeurs catalogue, séance, programme ; échange `send` / `pull` / `share`, `backup` ; impression : fiches séance et calendrier mensuel, `pnpm pdf` ; coach : propositions, vue Propositions du studio, vérifications de règles, skills `coach` et `import-vault`
- lot 7a : conseils ancrés au téléphone, vue Conseils, mode conseil du coach
- lot 7b : skill `catalogue`, commande `exo:image`
- lot 7c : skill `savoir`, liste blanche des sources vérifiée par `coach:check`
- lot 8 : dette, mineurs différés des lots 1, 3 et 7a
- lot 9 : postures à fond transparent, `postures:reprise`
- lot 10b : imprévu (décaler, séance légère, repos), `light` au studio
- lot 10c : accueil « ce qui compte » (objectif, clés de la semaine, jours tenus semaine et mois, bilan de fin, imprévu d'une clé passée)
- lot 10d : accueil simple, le reste sous « Plus », vue Programme à l'avance, plus de barre du bas
- lot 10e : mode revue du coach (`pnpm coach:revue`), mode séance légère (`variantOf`, vérifiée par `coach:check`)
- lot 10f : studio simplifié (accueil « cette semaine », grille compacte avec clé, propositions traitées repliées, bibliothèque des séances en groupes, éditeurs découpés)
- lot 10a : écran de séance « Studio calme », un seul thème aux encres franches (sombre / clair), essais repoussés à la revue finale sur ordinateur
- lot 11a : direction visuelle A « Terre », jetons OKLCH du thème, police unique Atkinson Hyperlegible Next, icônes de type, `PRODUCT.md` et `DESIGN.md`
- lot 11b : accueil en une carte, un seul bouton plein, « Pas aujourd'hui » sans question, « Autre chose » (version courte, récents et favoris, activités), notes, pause bureau « Fait » sans minuteur, pied Programme / Séances, vues `/autre` et `/seances`
- lot 11c : séance en cours — en-tête ⓘ / ☰, « Passer » en un tap avec bandeau « Annuler » / « Note », note d'exercice, repos ±15 s, ajuster « Cette fois » / « Les prochaines fois aussi », arrêter puis reprendre, fin sans écran, séance finie ou d'hier écrite seule
- lot 11d : calendrier Mois / Liste, page d'un jour (passé, à venir, hors programme), détail d'une entrée, Journal retiré, « Copier en lignes » dans Données, page Programme refaite
- lot 11e : retour selon l'historique (`ViewHeader`), titre de mois à la bonne semaine, vue Mois / Liste mémorisée, jour à activité (ajouter en plus ou « À la place de »), grand écran en colonne posée avec survol, page Programme titrée avec règles repliées
- lot 11f : PDF refaits — fiche du jour (une page A4 portrait par jour de la semaine, grille de cartes nom / posture / dose, accent seulement sur le filet d'en-tête), fiches séance et calendrier sans numéros de phase ni nom de programme, pied de sécurité sur les trois, un fichier par jour dans `pnpm pdf`, lien « Imprimer la fiche » à la page d'un jour et « Jours » dans Données
- lot 11g : studio refait — mise en page commune liste / détail + aperçu téléphone, accueil « À relire / Cette semaine / Téléphone », éditeur de séance en lignes avec barre Modifié et aperçu, relecture de proposition dans l'éditeur, détour vers l'exercice, programme grille en tête + panneau du jour
- dette 2 : restes 11b–11g (état du bundle, brouillon de séance, mise en page du studio, calendrier, lecteur, « Fait » d'activité, hauteur de la fiche du jour)
- dette 3 : séance arrêtée ne tient pas le jour (« Je l'ai faite » sur une séance arrêtée), pause en quittant le lecteur, retour après la fin, brouillons et date du studio, constantes et tests de l'impression
- lot 12a : sources d'exercices (`pnpm source:add` vidéo / page / PDF / images vers `data/sources/`, `pnpm source:index`, fiche par source, états brute → lue → triee), skill `sources`, skill `catalogue` depuis une fiche, types d'exercice `cardio` et `equilibre`
- lot 12b : objectifs du profil (`data/profil/objectifs.md`, vérifiés par `coach:check`), propositions de programme (`kind: programme`, complet ou suite) avec contrôles croisés, relecture et acceptation dans l'éditeur de programme du studio, mode programme du skill `coach`
- lot 13a : navigation et rôles — plus d'en-tête d'appli, date de l'accueil → calendrier, titre de la carte tapable (plus de « Voir »), « Pas aujourd'hui » en contour, « Autre chose » en lien, rangées `DayRow` (« Aussi aujourd'hui », « Chaque jour », bascule « Fait » avec « Annuler »), `PauseLine`, pied Programme / Séances / Paramètres, menu `/parametres` (Données, Réglages, Impression), séance `daily` (« Chaque jour », exclusive avec `quick`, à l'accueil, au jour et sur la fiche du jour imprimée), type `bureau` libellé « Pause », icône de mobilité `Rotate3d`, séance sans type = point vide, « Imprimer » en bouton à contour, rôles lien / action / information dans `DESIGN.md`
- lot 13b : fiche séance et calendrier — « Ajuster » compact et vignettes alignées, « Favori » au contour franc, « Imprimer » une seule séance depuis sa fiche (`?seance=`, « Rien à imprimer pour cette séance. »), liste du calendrier dans l'ordre « Aujourd'hui » / « À venir » / « Fait » avec « Voir la suite » après 7 lignes, bande de la semaine à la page d'un jour (jour affiché en contour épais, aujourd'hui → accueil, sans empiler l'historique), titre d'une carte retirée ou décalée en texte atténué (plus de barre), titre d'écran au palier Headline, bouton plein désactivé au contour franc, lignes « Aussi ce jour-là » au titre tapable (plus de « Voir »), pied de l'accueil vide collé en bas
- lot 14a : fondations visuelles et accueil — couvertures de séance au lavis sur plaque papier, navigation du bas Accueil / Exercices / Paramètres (plus de pied de liens), bande de la semaine en tuiles, en-tête de l'accueil avec bouton « Calendrier », carte du jour illustrée, rangées à contour avec durée, icônes `Coffee` (pause) et `Sunrise` (mobilité de chaque jour)
- lot 14b : parcours — « Commencer » et ▶ ouvrent la fiche de la séance (lancée de là), un seul « Modifier » ⇄ en feuille (« Reporter à demain », « Changer de séance », « Pas aujourd'hui »), « Déjà fait » sur la fiche d'une pause ou d'une séance de chaque jour, page d'un jour en lecture (`?jour=`), « Ajuster » derrière le réglage « Ajuster les doses sur le téléphone », fiche séance illustrée (couverture, contrôles ronds, tuiles durée / exercices / matériel), page « Exercices » (programme, grille illustrée des séances, catalogue replié par type) et fiche d'exercice `/exercice/:slug`, carte faite sur surface (plus inversée), bouton plein sur plaque à la paire d'accent du clair
- lot 14c : lecteur — en-tête ⓘ / « Phase · n / N » / ☰, posture sur plaque à hauteur souple, nom + une consigne, minuteur en grands chiffres avec fine barre (réglage « Minuteur : Chiffres / Anneau »), un bouton plein et trois actions de texte « Retour » · « Pause » / « Refaire » · « Passer », carte « Ensuite » au repos, « Ajuster la dose » du menu derrière le réglage, « Exercice précédent » sorti du menu
- lot 14d : calendrier en une seule page (mois ‹ ›, grille en tuiles, « À venir », « Fait », ligne de régularité, « Voir le programme » ; plus de Mois / Liste), paramètres en un seul écran en groupes (Téléphone, Séance, Affichage, Impression ; `/parametres/reglages` et `/parametres/impression` y ramènent), bouton retour unique (`BackButton`), titres de section en petites capitales (`section-label`), vignette d'exercice (`ExoThumb`), bandeau « Annuler » collé au-dessus de la navigation, « Autre chose », Programme, détail d'une entrée, feuille d'activité et aperçu du studio alignés sur le reste
- lot 14e : décisions après relecture — carte du jour au même squelette dans tous les états (plaque, couverture agrandie et coupée, une rangée d'actions de 48 px, bouton plein orange `--plate-action`), section « Chaque jour » renommée « Bonus » (`DAILY_LABEL`), cap de la semaine en tête du calendrier (`WeekCap`), rangée « Suivi » dans Exercices, postures à l'encre avec flèches rouille (`pnpm postures:encre`), captures sombres par défaut (`--clair` en plus), aperçu d'impression sur feuille blanche
- lot 14f : texte de la carte du jour au-dessus de la couverture (pleine largeur), « Modifier » ⇄ seul bouton pour changer d'avis dans tous les états (reporter, changer, « Remettre aujourd'hui », « Marquer non faite » ; `app/domain/modify.ts`), « Imprimer » à la page d'un jour en option (Paramètres → Impression), `pnpm backup` sans réglage, Figma rangé (écrans tels que codés, archive), puis écrans refaits en calques avec les composants (sombre et clair, captures gardées à côté)
- lot 15 : retours d'usage — jour passé (« Faite / Pas faite / Autre chose »), carte postale des jours libres, « Petits plus » et « Aussi au programme », lecteur refait (posture à hauteur fixe, série et côté en pastilles, notes de la séance au menu), sons synthétisés, fête de fin de séance, calendrier compact, Paramètres sur place et « Synchroniser » par dossier, repères (`data/reperes/`, un petit test par semaine et ses paliers), documents de vote (`pnpm retours`, skill `retours`)
- lot 15, retours du 2026-12-13 : carte du jour à hauteur unique, état en étiquette à côté de « Séance du jour », carnet de note en icône (point = note écrite), « Remplace » + titre barré, « Modifier » sur une séance arrêtée (le choix fait après l'arrêt l'emporte), toute la carte ouvre la fiche, retour rond partout
- Retours du 2026-12-14 : retour discret dans un en-tête simple (plein seulement sur une illustration), semaine et calendrier à la largeur des cartes, feuilles à saisie avec « Annuler » et l'action sur une rangée (`SheetActions`), fin de séance sans bouton « Note » (lot 19e), lien « Noter un autre repère » à l'accueil, export du journal dans le dossier de synchronisation s'il est choisi
- lot 16a : geste, muscles et articulations au catalogue (champs facultatifs, listes fermées dans `app/domain/schema.ts`, libellés dans `app/domain/body.ts`), dans le bundle, l'éditeur d'exercice et le skill `catalogue`
- lot 16b : les trois champs remplis sur tout le catalogue (tableaux et conventions dans `data/travail/zones/`)
- lot 16c : séries de renfo par geste et par jour (`app/domain/coverage.ts`), tableau « Séries par geste » à la page Programme du studio, muscles et articulations en texte sur la fiche d'exercice du téléphone, ligne « Prévu par semaine » de `coach:revue`, silhouette face / dos des muscles (`BodyMap`, dessin dans `app/web/lib/body-map.ts`) sur la fiche d'exercice et sous le tableau du studio
- lot 16d : les repères servent au coach — champs `decides`, `movements`, `objectifs` (ce dernier jamais dans le bundle, vérifié par `coach:check`), état des tests et objectifs sans repère à la fin de `coach:revue` (`app/domain/repere-facts.ts`), partie « Repères » dans chaque proposition, « Ce que ça change » sur la carte le jour du relevé
- lot 17a : Suivi et notes — onglets Accueil / Séances / Suivi / Paramètres, page `/suivi` (cap de la semaine, mois, rangées Programme / Mes tests / Mes notes ; `/calendrier`, `/reperes`, `/journal` y redirigent), un seul compte de jours tenus (semaine : tenus sur prévus ; mois : tenus seuls), entrée de journal `note` (note du jour, sans imprévu) et page Mes notes, effacement propagé (`removed`) pour `note` et `releve`, Mes tests par partie (`/suivi/tests`, fiche `/suivi/tests/:slug`), saisie illustrée avec date modifiable, correction et effacement, champs `part`, `question`, `images` des repères, test de la semaine ouvert depuis l'accueil
- lot 17b : bilan — séance dont les étapes portent `repere: <slug>` (exclusif avec `slug`), une étape de test par écran dans le lecteur (`BilanStep`, choix en vignettes, chiffre, chrono, mesure ; « Je passe » sans bandeau « Annuler »), fin de bilan (`BilanEnd`), tests du programme (`tests`, deux par semaine au plus, un par jour, « Prochain bilan » dans Mes tests), réponses du coach (`data/reponses/`, `reponses.json` dans le bundle, « Réponse du coach » sous une note, « Avant ta modification » si la note a changé, vérifiées par `coach:check`, « Notes sans réponse » dans `coach:revue`), skill `coach` mode réponses ; démo : séance `bilan-demo` au dernier samedi du programme
- lot 18 : bilan de départ (`/suivi/depart`) — repères `depart`, d'abord déclarés (version et combien sur une échelle d'images, « Jamais essayé », « Je ne sais pas »), puis essais après la séance d'échauffement `depart: true`, rangée « Bilan de départ » à l'accueil (carte `DepartCard` sans programme), pas de test de la semaine avant, niveaux dans Mes tests, lignes « Bilan de départ » et « Niveau par geste » de `coach:revue`
- lot 19 : cohérence — vocabulaire unique (« Fait », « Passer », « Autre chose », « ‹ Précédent » `PrevButton`, garde `vocabulaire.test.ts`), lecteur refait au gabarit fixe d'après Figma (plaque toujours réservée, panneau `--player-panel`, chiffre à taille unique, un seul rond Play / Pause, plus d'anneau ni de réglage « Minuteur »), sauts mesurés par `pnpm captures --sauts` (lecteur seul), champ −/+ aligné, départ en grille de 2, statuts en couleurs standard (`--status-*`, `StatusCard`) dans Données, carte arrêtée teintée, fin de séance en carte postale, Autre chose en grille, éditeur de tests au studio (`/studio/tests`), renumérotation des paliers (`renumbers`), Figma à jour
- lot 20 : retours de la revue d'écrans, partie décidée — carte du jour à flèche, « Modifier » et « Ajouter » unifiés, activités décalables, semaine qui glisse, onglet « Progrès », bilan de départ à la place de la séance du jour, Données centrées sur la synchronisation, détail d'une séance au format de la fiche, grille du programme en tête, filtres sur une ligne, menu du lecteur réduit ; le reste en maquettes votées le 2026-12-19 ; premier lot de votes appliqué : lecteur centré (papier puis panneau sombre), repos sur écran orange, cercle vide pour compter une série, avertissement en bandeau ; puis fin « Bravo » aux confettis de plusieurs couleurs, carte du bilan, niveaux d'un test en lignes (`LevelRow`), cartes de tests avec barre de niveaux, images d'un exercice ensemble, questions du départ réécrites, note du lecteur à un seul champ, série en « 2 / 2 »
- Ordre de mise en ligne : publier l'appli, l'ouvrir une fois, puis envoyer le bundle. L'architecture ci-dessous reste celle prévue par le design.
- lot 20, second vote (2026-12-19) : palette citron (`--primary` séparé de l'accent), tirets par exercice sur une carte arrêtée, confettis sur une carte faite, champ de note dans le menu du lecteur (écarts de forme retirés), chrono d'un test avec 5 s de mise en place, tests notés par côté (`sides`), Progrès en deux tuiles puis le mois, toutes les semaines du programme, phases à tours (`rounds`) en liste ou en images
- lot 20, suite (2026-12-19) : « Ajouter un tour » au menu du lecteur (`addRound`), une série se coche un instant avant la suite (`appDeps.checkMs`) ; un segment par série ou côté (`SetTrack`), dose dans ⓘ, exercice fini gardé quand on y revient, clavier qui ne couvre plus la note (`interactive-widget`) ; consignes d'exercice en neuf mots, mis en gras (`app/domain/cue.ts`, `CueText`), méthode dans les skills `catalogue`, `coach` et `sources`
- V1, textes (étapes 1 à 5) : variantes d'un exercice montrées sur le téléphone (`variants` dans le bundle, fiche et ⓘ du lecteur), `pnpm exo:check` (nom, consignes, tenue, geste, libellés de séance ; rappel en une ligne dans `compile`), export du journal relu avant d'être annoncé écrit et fichier vide signalé par `pnpm pull`
- V1, garde (étapes 6 et 7) : tout le catalogue au format des neuf mots ; la compilation (donc `send`, `share` et le studio) refuse un défaut de `pnpm exo:check`, la démo n'est pas concernée ; deux gestes de plus, `cotes-hanches` et `rotation-epaule`, jamais nommés « à zéro ». L'appli doit être publiée et ouverte avant d'envoyer un bundle qui les porte
- lot 21 : navigation, Calendrier, Progrès. **21a** : signes de navigation uniques (› page, ˅/˄ dépliage, rien = feuille, ‹ rond = retour ; garde `signs.test.ts`, règles dans `DESIGN.md`), barre de détail h-14 (titre en `text-lg` : le palier 20 px du projet, le plan disait `text-xl` = 28 px), `dayAgenda`, `useDayState`, `useDayModify`, bande de la semaine figée et réglage « Montrer la semaine » (`accueil-semaine`). **21b** : page `/calendrier` (`MonthGrid` avec point de test, `ProgrammeCard`, `CalendarDaySheet`), `/programme` et `/suivi?mois` y redirigent, `ProgrammeView` supprimée, icône Calendrier dans `DayHead`, plus de ‹ sur les pages de jour. **21c** : `cles?` au programme (bundle `keys`) et `lignes?` au repère, `key-tests.ts` (`keyTiles`, `gapText`), Progrès réécrit (tests de la semaine, « Tests clés » en tuiles à mini-courbe, « Tous les tests », notes), `TestsView` et `ProgressTile` supprimées, `/suivi/tests` redirige ; le skill `coach` propose les `cles`. Choix du constructeur : carte « Prochain bilan » retirée de Progrès (le Calendrier montre les jours de test) ; ligne « n jours tenus » du mois retirée (le Calendrier montre les jours tenus par inversion), à confirmer ; jour passé non fait = « Prévu », jamais « manqué » ; tests clés choisis par le coach (aucun nom ici) ; pas de `pnpm send` la nuit du lot (publier, ouvrir l'appli une fois, puis envoyer le matin) ; tuiles du Calendrier de 45 × 56 px à 360 px de large, sous la cible de 48 px, à vérifier ; sauts du lecteur à 0 ; bilan de départ : +8 px uniforme depuis le lot (la `ViewHeader` h-14 de `DepartView` remplace l'en-tête de 48 px, spec §1, voulu, identique dans tous les états) ; ceux de la saisie et du test viennent d'avant le lot. Code mort retiré : `nextBilan`, `weekRange` et `weekRelation`.
- matériel et lecteur (2026-12-22) : `needs[]` dans les notes d'exercice (porte, barre, montant), `data/profil/materiel.md`, contrôle dans `coach:check` (erreur) et `compile` (avertissement), cases « Il faut » dans l'éditeur d'exercice ; lecteur : 10 s pour se replacer après un repos avant une tenue, « −15 s » au repos, nom de l'exercice sur deux lignes
- lot 22 (2026-12-22) : studio refait en trois colonnes (liste, ce qu'on modifie, ce qu'on ajoute), rubriques Séances · Programme · Moi. **22a** : éditeur de séance en lignes, « Ajouter un exercice » à droite, modèles (`data/modeles/`), « Envoyer au téléphone ». **22b** : « Moi » (matériel, objectifs, notes du profil, avis, tests, consignes), écrit dans `data/profil/`, jamais dans le bundle. **22c** : idées du coach relues dans l'éditeur, « Je prends » / « Garder pour plus tard » / « Non merci » ; la répartition des objectifs ne bloque plus au studio (elle bloquait depuis le lot 12b), elle reste une erreur de `coach:check`. **22d** : programme lu comme une semaine type, une durée et des exceptions (`changes[]` inchangés dans la note) ; `refs[]` sur les exercices et les séances. **22e** : anciens écrans retirés, anciens liens redirigés
- lot 23 (2026-12-22) : studio revu selon le parcours Moi → Programme → Séances → Idées. Vue d'ensemble de « Moi », objectif et objectifs personnels en tête du programme, « Cette séance travaille » (doublons et compléments), rangées calmes et en-têtes de même hauteur, colonne de droite en onglets (travail, Références, Claude). Chat en lecture seule par la commande `claude` locale, profil et santé seulement sur accord ; rien dans l'appli publiée
- lot 24 (nuit du 2026-12-22 au 23, sur la branche `lot-24`) : studio au calme et accueil allégé. **Séance** : rangée de 56 px, dose en texte qui s'ouvre en − / + au toucher, « Remplacer » et « Retirer » dans « … », séances rangées en « Dans le programme / Autres / Anciennes » (`app/domain/seance-use.ts`), filtres derrière « Filtrer · n ». **Programme** : semaine type puis « Évolution » (une ligne par semaine), le reste replié avec son résumé, création en quatre choix ; données inchangées. **Moi et Idées** : objectifs en lecture, avis cités, idées de plus de sept jours repliées. **Téléphone** : repli « En plus, si tu veux · n » (`hub-split.ts`), « Autres séances · n », voix de l'appareil coupée par défaut (`voice.ts`, `useVoice`), rappel par fichier d'agenda (`ics.ts`). `--sauts --studio` suit les nouveaux écrans
- lot 25a (2026-12-26, branche `lot-25a-plan`) : page **Plan** du studio, une ligne par jour et une colonne par semaine (`app/domain/plan-grid.ts`), écriture automatique avec « Annuler » 8 s, volet d'un jour (séance, doses par semaine), « À regarder » (`app/domain/plan-alerts.ts`, règles de `data/profil/regles.md`), « Régler le plan », nombre de changements à envoyer. Format, tout facultatif : `minutes` d'une activité, `rounds[]` et `changes[]` dès le premier bloc, `objectifs` et `voulu` (jamais dans le bundle). Téléphone : tours et minutes de la semaine affichés. Les séances du studio viendront avec le lot 25b.
- lot 25b (2026-12-26, branche `lot-25b-seances`) : pages **Séances**, **Séance**, **Exercices**, **Exercice** et **Calendrier** du studio, d'après la maquette acceptée. Lecture d'abord, volet au toucher, enregistrement seul (600 ms, « Annuler » 8 s) ; anciens éditeurs sous `/reglages`. Calendrier (`app/domain/studio-calendar.ts`) : mois et semaine réels, gestes écrits dans `data/journal/` (`app/node/studio-journal.ts`, GET/POST `/api/studio/journal`), jamais sur le téléphone. Domaine : `seance-list`, `seance-view`, `step-choices`, `exercise-list`. `--sauts --studio` suit ces pages
- lot 25d (2026-12-26, branche `lot-25d-profil-objectifs`) : pages **Profil** et **Objectifs** du studio, d'après la maquette acceptée (Profil : tour 10). `data/profil/fiche.md` (`app/domain/fiche.ts`, GET et PUT `/api/studio/profil/fiche`) : volets avec « Enregistrer » (depuis le 2026-12-27), annuler / rétablir, historique filtrable, copié ou exporté en PDF (`fiche-history.ts`), courbe du poids (`weight-chart.ts`) ; `app/domain/objectif-view.ts` place un objectif sur son chemin (mesuré, déclaré ou pas mesuré) et dans le plan. Champs facultatifs dans `objectifs.md`. Anciens écrans sous `/studio/profil/notes`. `--sauts --studio` suit ces pages
- lot 25e (2026-12-27, branche `lot-25e-nettoyage`) : ménage du studio. Anciennes pages « Moi » et notes du profil retirées (leurs liens sont redirigés), plus d'écriture des notes de texte par l'API (405). Matériel modifiable dans Profil, tests et édition des objectifs sous Objectifs, « Mes consignes » dans « … ». `materiel` sort de `fiche.md` (seule source : `materiel.md`). Programme actif : en cours, sinon le plus proche à venir, sinon le dernier commencé
- lot 25f (2026-12-27, branche `lot-25f-retour`) : annuler / rétablir dans l'en-tête du studio pour Plan, Séance, Exercice et Profil, matériel compris (`HistoryButtons`, `history.ts`), Ctrl+Maj+Z. L'historique survit à l'enregistrement automatique ; les doses du plan parties avec une étape reviennent avec elle
- correction (2026-12-27) : hors programme, un élément décalé vers un jour et pas fait n'y cache plus la séance faite dans le calendrier du téléphone (`isHeldDay`).
- lot 26 (2026-12-28, branche `lot-26-donnees-materiel`) : groupe « Téléphone » des Paramètres refait, deux rangées, Données [Importer] et Journal [Exporter]. « Importer » lit seulement, « Exporter » écrit seulement ; l'ouverture de l'appli fait encore les deux si l'accès est donné. `StatusPill` (statuts en une ligne), plus de pastille « À synchroniser ». Matériel dit une seule fois sur la fiche séance. Pesée : date et heure sur une ligne, case « À jeun ». Footing : distance du jour par parcours connu (tuiles avec tracé, carte derrière en option) ou en km, page `/studio/parcours`, note `data/parcours/footing.md`, `parcours.json` dans le bundle.
- lot 27 : endroits dans le temps — notes datées par endroit (mots, sens, intensité), bande des douze derniers mois, notes et avis repliables, note d'un endroit depuis le téléphone (`kind: endroit`, `endroits.json` : noms et dernière intensité seulement), une seule échelle de douleur 0 à 10 aux mots de la HAS ; `importInPage` réparé (`pnpm captures` attendait un élément retiré au lot 26)
- lot 28 (2026-12-29, branche `lot-28-lecteur`) : lecteur de séance refait d'après la maquette — image agrandie et retournée selon le côté (`side`), pilules G / D, ⓘ à droite de •••, fiche en encadrés (`ExerciseGuide`), note plein écran (`PlayerNote`), échelle de douleur à curseur, « Refaire » noté en plus (`redone`), temps pour se placer pris sur le repos (`splitRest`)
- états de Données et Journal (2026-12-29, branche `etat-donnees`) : la place réservée dit toujours où on en est (« Données à jour », « Nouvelles données », « Pas encore vérifié » sans accès au dossier ; « Journal à jour », « n entrées à exporter »). Revérifié au retour au premier plan et en ouvrant Paramètres ; un effacement compte comme à exporter ; un `bundle.zip` déjà lu n'est pas rouvert.
- signal d'import et fiche unique (2026-12-31, branche `import-et-fiche-unique`) : chaque envoi publie la date des données (branche `version`, date et heure seulement), lue par l'appli : point sur Paramètres, « Nouvelles données », « À jour », « Pas de réseau », « Fichier pas reçu » ; `/exercice/:slug` ouvre `ExerciseGuide`, avec le repli `ExerciseMore` ; `PostureFigure` retiré.

**Fait (après 12b) : apprentissage des sources**, travail de contenu sans code (skills `sources`,
`catalogue`, puis `coach` mode programme). Catalogue, postures et programme faits (2026-12-09).
Plan et état dans `data/travail/` (`.specs/01_active/pwa/apprentissage-sources.md`).

## Anciennes règles d'écran de `CLAUDE.md` (archivées le 2026-12-31)

Texte tel quel, lots 11 à 28 : les lignes se remplacent l'une l'autre. **Périmé par endroits** ; l'état actuel est
dans `CLAUDE.md` § Design.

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
- **Voir les exercices avant de commencer (2026-12-31)** : fiche séance, toucher une rangée ouvre `ExerciseGuide`
  (`?exercice=<id>`), avec « ‹ Préc. · n / N · Suiv. › ». Un exercice en plusieurs gestes (variantes « 1. Nom : … ») a un
  encadré par geste, avec les postures qui portent ce nom (`gesturesOf`). Une dose en `duration` ne dit plus « Tenir ».
- **Retour sur « Séances » (2026-12-31)** : filtres et replis ouverts gardés le temps d'une fiche (`useSeancesPlace`), la
  position de défilement revient ; toute autre page remet à zéro.
- **Carte du jour et puces (2026-12-31)** : le bouton principal dit l'action puis l'état (plus de pilule en haut, plus de
  « Remettre » direct) ; crayon et carnet à la suite, à leur largeur ; « Fait » sur vert tendre. Activité faite : durée et distance se corrigent par « Modifier »
  (`effort`), le carnet garde le mot seul, `ActivitySheet` n'a plus de champ de note. Puces : un sens et une couleur
  (`--dot`) ; aujourd'hui en contour dans la bande de la semaine.
- **État de la carte du jour (2026-12-31)** : l'état n'est plus un bouton (il faisait la même chose que le crayon), mais un mot
  sur un halo flou ; carnet sans crayon dans son icône ; le crayon d'une activité faite ouvre directement durée et distance,
  avec « Pas fait » en bas.
- **Aujourd'hui dans la bande, icône de l'appli (2026-12-31)** : aujourd'hui affiché = tuile pleine à l'accent, sinon contour à
  l'accent (l'accent contre la tuile inversée ne se voyait pas). Icônes de la PWA renommées `icone-citron-*` : l'image avait
  changé sans changer de nom, Chrome peut alors garder l'ancienne sur le téléphone.
- **Figma remis au niveau du code (2027-01-01)** : les 42 écrans redessinés en calques dans les deux thèmes et 29 composants
  (section « lot 28 »), à côté des anciens cadres, jamais supprimés ; quatre styles de texte (lecteur, repos, nom, fête) et la
  couleur `plate/guide` ajoutés ; `figma:diff` à 0. Champ durée de la feuille
  d'activité à 112 px comme dans l'appli.
- **Lot N1, nutrition : savoir et coach (2027-01-01)** : aucun écran, aucun suivi de repas. Liste blanche du savoir étendue à
  quatre organismes publics (`mangerbouger.fr`, `anses.fr`, `efsa.europa.eu`, `sante.fr`) ; dossier `data/savoir/nutrition/`
  (`SAVOIR_PARTS`), lu aussi par le studio ; `coach:check` contrôle les résumés PubMed (« résumé seulement », jamais
  `confiance: haute` à eux seuls, jamais seuls pour une règle médicale). Skill `coach` : garde-fou « Alimentation » (ni jeûne, ni
  cure, ni complément, ni menu, ni cause) et un paragraphe de 3 lignes au plus à la revue. Bundle, journal et téléphone inchangés.
- **Lot N2, tour de taille** (2027-01-01) : type de repère `longueur` (centimètres), sans paliers ni bilan de départ, `lignes`
  permises. Saisie, fiche (dernier résultat en tête, « Pas encore fait » sinon), courbe, rangée du test de la semaine
  (« Dernière fois : … ») et éditeur du studio. La courbe d'un test trace et nomme enfin ses `lignes`, pesée comprise, avec leur
  valeur si le nom ne la dit pas. Skill `coach` : tour de taille à la revue du mois, en chiffres seulement. Petits points de N1 : index
  du studio par liste autorisée, source à deux adresses comptée comme résumé. Formats inchangés (bundle 2, journal 2), mais une appli
  d'avant ce lot refuse le bundle : publier l'appli, l'ouvrir une fois, puis envoyer.
