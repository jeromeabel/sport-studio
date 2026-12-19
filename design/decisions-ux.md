# Décisions UX : choix, raisons, références

Ce que l'appli fait, pourquoi, et sur quoi cela s'appuie. Le cadre produit est dans `PRODUCT.md`,
le système visuel dans `DESIGN.md`. État au 2026-12-13 (lots 10 à 15).

**Lire la colonne « Appui »**

- **Source** : une règle ou une étude publiée va dans ce sens ; le lien y mène.
- **Exemple** : une autre appli fait pareil. C'est le discours de son éditeur, pas une mesure.
- **Demande** : retour d'usage ou vote de l'utilisateur. Il l'emporte sur une source.
- **Maison** : notre choix, sans source trouvée. À revoir en premier si l'usage le contredit.

Les pages d'applis et de guides ont été lues entre les lots 11 et 15 ; leur contenu peut changer.
Liens contrôlés le 2026-12-13 (SAP, Contentful et PubMed refusent le contrôle automatique).

## 1. Principes

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Un seul bouton plein par écran | Plusieurs boutons proéminents obligent à comparer avant d'agir | Source : [Apple, Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons) (un ou deux par vue), [Android](https://developer.android.com/develop/ui/compose/components/button) (idéalement un par page). Nous prenons la version stricte |
| Plein, contour, texte : trois niveaux, même hauteur | Le style dit l'importance ; deux tailles côte à côte lisent comme une incohérence | Source : [Apple, Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [NN/g](https://www.nngroup.com/articles/button-states-communicate-interaction/) |
| Chevron = on change d'écran ; bord = on agit ; rien = on lit | Savoir ce qui se touche sans essayer | Maison |
| L'essentiel d'abord, le reste à un tap | Ce qui est sur le premier écran est perçu comme important ; trop d'options l'affaiblit. Deux niveaux au plus | Source : [NN/g, divulgation progressive](https://www.nngroup.com/articles/progressive-disclosure/) |
| Cibles d'au moins 48 px | Mains occupées, téléphone au sol | Source : [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) (24 px), Apple (44 pt). 48 px : marge maison. Exception : les jours de la semaine et du calendrier font 45 px de large à 360 px, pour s'aligner sur les cartes |
| L'appli propose un choix déjà fait, modifiable | La plupart des gens gardent la valeur par défaut : elle doit être la plus probable | Source : [NN/g, valeurs par défaut](https://www.nngroup.com/articles/the-power-of-defaults/) |

## 2. Accueil et carte du jour

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Une carte, la séance du jour, illustrée | Une seule question à l'ouverture : que fait-on aujourd'hui ? | Maison |
| Même hauteur (216 px) et même squelette dans tous les états : prévue, arrêtée, faite, retirée, à venir, remplacée | L'œil retrouve chaque élément à sa place ; la page ne saute pas quand l'état change | Demande. Même règle chez Adobe Spectrum, Cards (même hauteur, place constante du badge) ; page introuvable au contrôle des liens, donc sans lien |
| « Séance du jour » et l'état en étiquette sur la même ligne | L'état se lit avant le titre, toujours au même endroit | Demande. Source : [SAP Fiori, Card header](https://www.sap.com/design-system/fiori-design-android/v26-1/components/cards-and-layouts/card-header/usage) |
| L'étiquette porte un mot et une icône, jamais la couleur seule | Lisible sans distinguer les couleurs | Source : [VA, Card](https://design.va.gov/components/card), [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| Prévu et fait sur la même carte | Une seule carte à suivre, pas deux listes à rapprocher | Exemple : [TrainingPeaks](https://www.trainingpeaks.com/learn/trainingpeaks-athlete-user-guide/). Son rouge pour une séance manquée est écarté |
| Toute la carte ouvre la fiche | On touche l'image en s'attendant à voir la séance | Demande |
| Texte au-dessus de la couverture, pleine largeur | Les titres longs ne sont plus coupés par l'image | Demande |
| Bouton plein à l'encre `--plate-action` sur la plaque, citron sur fond sombre (lot 20) | Le citron voté ne se détache pas du papier ; l'encre y est la plus lisible | Vote de l'utilisateur ; contrastes testés. Source : [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) (3:1) |
| « Remplace » + titre d'origine barré et atténué | Ce qui a changé se voit sans phrase ; barré = plus prévu | Demande, traitement maison |
| Note derrière un carnet rond, en haut à droite ; un point si elle est écrite | Deux lignes de note prenaient la place de l'action ; le point dit qu'il y a quelque chose à relire | Demande, forme maison. L'icône seule déroge à la règle § 6 : elle a un nom accessible, à surveiller à l'usage |
| Séances secondaires en rangées (« Aussi au programme », « Petits plus ») | Elles ne concurrencent pas l'action principale | Vote (noms). Source : [NN/g, hiérarchie visuelle](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) |

## 3. Changer d'avis

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Un seul bouton « Modifier », dans tous les états, y compris après un arrêt | Un seul endroit à retenir. Après un arrêt, le choix fait ensuite l'emporte | Demande |
| Une feuille du bas pour ces choix | Choix courts, liés à la carte qui reste visible derrière | Source : [NN/g, Bottom sheets](https://www.nngroup.com/articles/bottom-sheet/), [Apple, Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets) (une seule à la fois) |
| « Reporter » et « Pas aujourd'hui » sont deux choix distincts | Faire un autre jour n'est pas ne pas faire | Exemple : Runna, [sauter](https://support.runna.com/en/articles/15012850-how-and-when-to-skip-a-run-managing-missed-sessions-in-your-training-plan) et [déplacer](https://support.runna.com/en/articles/10137793-how-to-use-and-manage-your-training-calendar) |
| « Pas aujourd'hui » ne demande aucune raison | Sauter est une décision, pas une faute à expliquer | Maison. Exemple proche : [Structured, Replan](https://structured.app/blog/replan) (chaque issue est permise) |
| Remplacer plutôt que supprimer puis ajouter | La place dans la semaine est gardée | Exemple : [Hevy](https://www.hevyapp.com/features/track-workouts/) |
| « Annuler » pendant quelques secondes au lieu de « Êtes-vous sûr ? » | L'action courante reste à un tap, l'erreur se rattrape | Maison |
| Jour passé sans trace : « Pas notée », puis « Faite / Pas faite / Autre chose » | L'appli ne sait pas ce qui s'est passé : elle le demande, sans conclure | Vote. Contre-exemple : TrainerRoad, où des utilisateurs butent sur le marquage des séances ([1](https://www.trainerroad.com/forum/t/feature-request-add-workout-completed-quick-link-to-calendar/5665/5.md), [2](https://www.trainerroad.com/forum/t/custom-workout-creator/48100)) |

## 4. Calendrier et page d'un jour

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Bande de la semaine à l'accueil, mois dans le calendrier | Le proche d'abord, le mois pour sauter à une date | Exemple : [Fantastical](https://www.flexibits.com/fantastical-ios/help/calendar-views) |
| Une seule page : grille, « À venir », « Fait » | Plus de bascule Mois / Liste à choisir | Maison. Exemple proche : [Things](https://culturedcode.com/things/features/) (une liste datée) |
| État d'un jour par la forme et le remplissage | Se lit sans couleur et une fois imprimé en noir et blanc | Source : [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), [1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| Marque d'état petite, contenu neutre | L'état reste repérable sans gêner la lecture | Exemple : [TrainingPeaks, refonte du calendrier](https://www.trainingpeaks.com/coach-blog/trainingpeaks-calendar-refresh/) |
| Cap de la semaine en toutes lettres (« 3 jours tenus sur 4 prévus ») | Une phrase se comprend sans légende | Maison |
| Le calendrier dit quand ; le programme dit quoi et pourquoi | Deux questions, deux pages | Maison |
| Aujourd'hui (point orange) distinct du jour affiché (contour) | On peut regarder un autre jour sans perdre aujourd'hui | Maison |
| Page d'un autre jour en lecture, sans « Commencer » | On ne lance pas par erreur la séance d'un autre jour | Maison |

## 5. Lecteur de séance

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Pas de navigation, rien d'étranger à l'exercice | En mouvement, on ne trie pas l'information | Source : [Apple, Workouts](https://developer.apple.com/design/human-interface-guidelines/workouts) |
| Minuteur en grands chiffres, jamais sous 6 rem ; anneau au choix | Lu à 2 m. Les chiffres disent le temps, la barre fine dit l'avancée | Source : Apple, [Workouts](https://developer.apple.com/design/human-interface-guidelines/workouts) et [Typography](https://developer.apple.com/design/human-interface-guidelines/typography) (grands corps, contraste). Chiffres par défaut : maison |
| Chiffres à largeur fixe | Le compte ne tremble pas à chaque seconde | Source : [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric) pour la propriété |
| Image + texte court | L'image aide à retenir et à suivre la consigne | Source : Houts 2006 ([PMID 16122896](https://pubmed.ncbi.nlm.nih.gov/16122896/)). Sur les supports d'exercices, les preuves sont de très faible qualité : Emmerson 2019 ([PMID 30582358](https://pubmed.ncbi.nlm.nih.gov/30582358/)) |
| Une consigne à l'écran, le reste sous ⓘ | Une chose à penser pendant l'effort. Consigne tournée vers l'effet du geste de préférence | Source pour l'attention externe : Chua 2021 ([PMID 34843301](https://pubmed.ncbi.nlm.nih.gov/34843301/)), [Hunt](https://pmc.ncbi.nlm.nih.gov/articles/PMC5675366). Une seule : maison |
| Posture à hauteur fixe | Rien ne bouge d'un exercice à l'autre | Demande. Source : [web.dev, CLS](https://web.dev/articles/optimize-cls) (réserver la place) |
| Série et côté en pastilles | Se situer d'un coup d'œil | Demande, forme maison |
| Repos lancé seul, −15 s / +15 s | Aucune manipulation entre deux séries ; un cran fixe se touche sans viser | Exemple : [Hevy](https://www.hevyapp.com/features/workout-rest-timer/) |
| Un seul tap pour « fait », corrections plus tard | Un geste grossier pendant l'effort, la précision après | Exemple : [Streaks Workout](https://apps.apple.com/us/app/streaks-workout/id1044950341) |
| Carte « Ensuite » pendant le repos | Le temps de se placer et de prendre le matériel | Exemple : [Sworkit](https://intercom.help/sworkit/en/articles/2592280-turn-on-off-audio-cues), [Nike](https://www.nike.com/help/a/ntc-info) |
| Compte de préparation avant une tenue | Le temps tenu ne se perd pas à s'installer | Exemple : [Interval Timer](https://apps.apple.com/app/interval-timer/id1327053127) |
| L'écran reste allumé | On ne touche pas le téléphone pendant une tenue | Source technique : [Wake Lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) |
| Écarts de forme à cocher dans la note | Dire « pas possible comme indiqué » sans écrire une phrase | Demande (note de vote) |
| Douleur de 0 à 10, les deux bouts nommés | Échelle connue ; les mots aux extrémités fixent le sens | Source : Hjermstad 2011 ([PMID 21621130](https://pubmed.ncbi.nlm.nih.gov/21621130/)) |

## 6. Sons, mouvement, fin de séance

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Un son distinct par évènement, doublé d'une vibration | À 2 m, on entend le changement avant de le voir | Exemple : [Centr](https://help.centr.com/en-US/understanding-rest-timers-and-workout-intervals-3233660). Technique : [vibration](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API) (absente de Safari iOS) |
| Sons très courts | Un son bref gêne moins la musique en cours | Source : [Chromium, audio focus](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/media/audio_focus.md), [WCAG 1.4.2](https://www.w3.org/WAI/WCAG22/Understanding/audio-control.html) (moins de 3 s) |
| Trois sonorités : Bois, Cloche, Doux | Les goûts diffèrent | Vote |
| Animations brèves, jamais seules à porter l'information | Trop lente, une animation est vécue comme un délai | Source : [Apple, Motion](https://developer.apple.com/design/human-interface-guidelines/motion), [NN/g, durées](https://www.nngroup.com/articles/animation-duration/) (100 à 400 ms) |
| « Réduire les animations » respecté | Le mouvement peut provoquer un malaise | Source : [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion) |
| Petite fête en fin de séance, éclats autour de l'image, rien derrière | Marquer la fin avec plaisir, sans couvrir le dessin | Demande, puis vote « plus discret » |
| Citations dans la même rotation que les messages | Varier sans ajouter d'écran | Vote. Textes : [Montaigne](https://fr.wikisource.org/wiki/Page%3AMontaigne_-_Essais%2C_%C3%89d_de_Bordeaux%2C_3.djvu/37), [Lao-tseu](https://fr.wikisource.org/wiki/Tao_Te_King_(Stanislas_Julien)/Chapitre_64), [La Fontaine](https://en.wikiquote.org/wiki/La_Fontaine), [Boileau](https://en.wikiquote.org/wiki/Nicolas_Boileau-Despr%C3%A9aux), [Machado](https://es.wikisource.org/wiki/Proverbios_y_cantares_(Campos_de_Castilla)) (notre traduction) |

## 7. Ton et motivation

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Pas de série de jours | Une série rompue décourage de continuer | Source : [Silverman, sept études](https://udel.edu/udaily/2024/march/power-of-streaks-motivation-jackie-silverman) |
| Dire ce qui a été fait, jamais ce qui manque | « Vous êtes venu 42 jours » plutôt que « vous avez perdu » | Source (article) : [Smashing Magazine](https://smashingmagazine.com/2026/02/designing-streak-system-ux-psychology/) |
| Le repos et l'imprévu sont des choix enregistrés | Pas de culpabilité ; le plan continue | Exemple : [Gentler Streak](https://gentlerstories.com/gentlerstreak/), [pause des anneaux d'Apple](https://support.apple.com/guide/watch/apd29b30023c/watchos) |
| Ni vert de réussite, ni rouge d'échec, ni « manqué » | Ces couleurs portent un jugement ; un jour fait est fait, pas réussi | Constat : [Carbon](https://carbondesignsystem.com/patterns/status-indicator-pattern/) (vert = succès, rouge = danger). Les refuser : maison |
| « Fait » par inversion de la tuile | Très visible, sans jugement | Maison. Source : Carbon et WCAG (au moins deux moyens par état) |
| Repères : un petit test par semaine, un palier atteint le reste, jamais de retard | Voir un progrès réel sans courir après un score | Demande, règles maison, vote « ok » |

## 8. Exercices et fiche de séance

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Grille illustrée, filtres par type, favorites d'abord | On reconnaît une séance à son image ; on réduit vite la liste | Demande. Exemple pour les filtres : [Hevy](https://www.hevyapp.com/features/exercise-library/) |
| Lien « Programme » sur un fond plus marqué | On ne voyait pas que c'était un lien | Demande |
| Filtres resserrés entre deux lignes | Proches, ils se lisent comme un seul groupe | Demande. Source : [NN/g, proximité](https://www.nngroup.com/articles/gestalt-proximity/) |
| Retour rond partout ; discret dans un en-tête simple, plein sur une image | Un seul geste à reconnaître ; plein, il attirait l'œil plus que le titre et le bouton principal | Demande (2026-12-14) |
| « Commencer » ouvre la fiche, la séance part de là | Voir durée et matériel avant de s'y mettre | Maison |
| Durée, exercices, matériel en trois tuiles | Les trois questions avant de commencer | Maison |

## 9. Système visuel

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Neutres chauds à rôles fixes, un seul accent | Une couleur, un sens ; les paires illisibles deviennent impossibles | Source : [Radix, échelle](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) et [composition](https://www.radix-ui.com/colors/docs/palette-composition/composing-a-palette), [Apple, Color](https://developer.apple.com/design/human-interface-guidelines/color). Terre et abricot : choisis sur maquettes par l'utilisateur |
| Jetons en OKLCH | La clarté réglée est celle que l'on perçoit | Source : [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/oklch), [Evil Martians](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl) |
| Sombre par défaut, clair au choix ou selon le système | À vision normale, le clair se lit souvent mieux : il reste donc à un réglage | Source : [NN/g, Dark mode](https://www.nngroup.com/articles/dark-mode/) pour laisser le choix. Le sombre par défaut : maison, contre le constat général |
| Contrastes testés dans le code | Un changement de jeton ne casse pas la lecture en silence | Source : [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) (4,5:1), [1.4.6](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html) (7:1) |
| Une police, Atkinson Hyperlegible Next, hébergée dans l'appli | Lettres et chiffres bien distincts : lire à 2 m ressemble à lire avec une vue faible | Source : [Braille Institute](https://www.brailleinstitute.org/freefont/), [web.dev](https://web.dev/articles/font-best-practices). Le rapprochement est le nôtre |
| Icônes avec libellé, d'une seule famille | Très peu d'icônes se comprennent seules | Source : [NN/g](https://www.nngroup.com/articles/icon-usability/), [Lucide](https://lucide.dev/guide/design/icon-design-guide) |
| « Étirer » (double flèche) pour la souplesse | La fleur n'évoquait pas la souplesse | Vote |
| Postures à l'encre sur plaque papier, dans les deux modes | Un dessin fait pour un fond clair perd ses détails sur fond sombre | Source : [Apple, Dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) |
| Illustration et minuteur, pas de vidéo | Une image se lit d'un regard, sans réseau | Exemple : [Bend](https://apps.apple.com/us/app/bend-stretching-flexibility/id1513988468) |

## 10. Studio (ordinateur)

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Liste à gauche, détail au centre, sélection toujours surlignée | Parcourir sans perdre l'élément ouvert | Source : [Primer](https://primer.style/foundations/layout), [Apple, Split views](https://developer.apple.com/design/human-interface-guidelines/split-views) |
| Aperçu téléphone à côté du formulaire, à jour pendant la saisie | Juger le résultat au moment où l'on tape | Exemple : [Contentful](https://www.contentful.com/help/preview/live-preview/), [Sanity](https://www.sanity.io/docs/user-guides/preview-and-page-building) |
| Aperçu à un format de téléphone fixe | Ne pas juger une vue à une largeur qu'elle n'aura jamais | Exemple : [Storybook](https://storybook.js.org/docs/essentials/viewport) |
| Programme en grille semaines × jours, changements surlignés | Suivre un même jour au fil des semaines sans ouvrir chaque séance | Exemple : [Everfit](https://help.everfit.io/en/articles/12007197-studio-program-master-planner), [TeamBuildr](https://www.teambuildr.com/build-hub) |
| Espace avant cadres | Trop de cadres ajoutent du désordre | Source : NN/g, [proximité](https://www.nngroup.com/articles/gestalt-proximity/) et [région commune](https://www.nngroup.com/articles/common-region/) |
| Libellés au-dessus des champs, sections courtes, lignes de texte bornées | Un seul bord gauche à balayer | Source : [Carbon, Forms](https://carbondesignsystem.com/patterns/forms-pattern/), [NN/g](https://www.nngroup.com/articles/form-design-white-space/), [Baymard](https://baymard.com/blog/line-length-readability) (50 à 75 caractères) |
| Lien retour, pas de fil d'Ariane en plus | Les deux se concurrencent | Source : [GOV.UK, Back link](https://design-system.service.gov.uk/components/back-link/) |
| « Utilisé dans » sur un exercice | Savoir ce qu'un changement touche | Exemple : [Sanity](https://www.sanity.io/docs/studio/incoming-references) |

## 11. Impression

| Choix | Pourquoi | Appui |
| --- | --- | --- |
| Fiche du jour : une page A4, image, nom et dose par carte | Se suit au mur, sans téléphone | Exemple : [Physitrack](https://support.physitrack.com/article/149-print-your-exercise-programme). Mise en page maison |
| Accent sur le seul filet d'en-tête | Reste lisible en noir et blanc | Maison |
| « Imprimer » sur chaque jour en option | Peu utilisé : il n'a pas à occuper l'écran | Demande |

## 12. Écarté

| Idée | Pourquoi non |
| --- | --- |
| Séries, badges, trophées, anneaux en %, calories | Contraire au ton (§ 7) |
| [Feu tricolore pour la douleur](https://www.sralab.org/sites/default/files/2017-04/Pain%20Activity%20Traffic%20Light%202017.pdf) | Interprétation qui revient à un soignant, et couleurs de réussite et d'échec |
| Rappels programmés hors ligne | [Notification Triggers](https://developer.chrome.com/docs/web-platform/notification-triggers) n'est pas une API sur laquelle compter |
| Voix, « toucher n'importe où » | Décision de l'utilisateur (2026-12-08) |
| Vidéo par défaut | Poids, réseau, attention |
| Gestes de balayage | Invisibles, et peu sûrs téléphone au sol |
| Animations entre pages (View Transitions) | Aucun besoin constaté |

## Tenir cette note à jour

Un choix nouveau ou changé = une ligne ici, dans le même commit. Pas de source trouvée : écrire
« Maison », ne pas en chercher une après coup pour faire bien. Aucun fait personnel : une demande se
résume au besoin d'interface, jamais à la santé, aux séances ou aux objectifs de la personne.
