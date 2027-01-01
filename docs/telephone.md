# Utiliser l'appli sur le téléphone

L'appli est une PWA : elle fonctionne hors ligne une fois ouverte, et ses données restent sur le
téléphone.

## Installer

1. Ouvrir https://jeromeabel.github.io/sport-studio/ dans **Chrome** sur le téléphone.
2. Menu ⋮ → « Installer l'application ».
3. Vérifier que Sport Studio figure dans *Paramètres → Applications*. Sinon, ce n'est qu'un
   raccourci (« Ajouter à l'écran d'accueil », Firefox, Samsung Internet) : l'appli marche, mais
   *Partager → Sport Studio* n'apparaît pas. Supprimer le raccourci et réinstaller depuis Chrome.

## Importer un bundle

Sur l'ordinateur, `pnpm send` (câble USB, téléphone déverrouillé en « transfert de fichiers ») le
copie dans `Download/SportStudio/`. Sans câble, `pnpm share` affiche un QR : l'ouvrir sur le
téléphone (même wifi), « Télécharger le bundle ». Puis :

- Paramètres → Téléphone, ligne « Données » → « Importer » (Chrome sur Android) : la première fois, choisir le dossier
  `Download/SportStudio`. Ensuite, un tap prend le dernier fichier. À l'ouverture, si l'accès est
  encore permis, l'appli importe et dépose le journal d'elle-même. Un fichier plus ancien ou invalide
  ne remplace jamais le bon. Sans accès aux dossiers, le même bouton fait choisir le fichier.
  « Version du … » est la date des données du téléphone, pas celle de l'import. Dessous, la ligne dit
  où on en est (voir « Faut-il importer ? ») ; ou
- Paramètres → « Autres actions » → « Importer un autre fichier » ; ou
- dans Fichiers, ouvrir le zip : *Partager* puis *Sport Studio*. Le fichier reçu s'affiche, un tap
  sur « Confirmer » le valide.

Un fichier invalide est refusé avec un message ; rien n'est écrasé. Le journal est conservé.

### Faut-il importer ?

Une **puce sur l'onglet Paramètres** : des données plus récentes attendent. Pas de puce : rien à faire.

Chaque envoi (`pnpm send`, « Envoyer au téléphone », téléchargement depuis `pnpm share`) publie la date
et l'heure des données, rien d'autre, dans la branche `version` du dépôt public. Le téléphone la lit à
l'ouverture, au retour dans l'appli et en arrivant sur Paramètres (quelques minutes de décalage
possibles), même sans accès au dossier. La ligne « Données » dit alors :

- « Nouvelles données » : « Importer » devient le bouton plein ; reste affiché sans réseau ;
- « À jour » : rien à importer ;
- « Pas de réseau » : la date n'a pas pu être lue, on ne sait pas ;
- « Fichier pas reçu » : une version plus récente existe, mais le dossier contient encore l'ancienne ;
  refaire l'envoi.

Ordinateur sans réseau pendant l'envoi : le fichier part quand même, la date n'est pas publiée, et
l'ordinateur le dit.

## L'accueil : une carte pour le jour

En haut, « Aujourd'hui » et la date, avec le bouton rond **Calendrier** à droite. Dessous, la bande de
la semaine (une icône de type par jour ; aujourd'hui en couleur, un autre jour choisi en tuile inversée) : un tap sur un autre jour ouvre
la **page de ce jour**. Paramètres → Affichage → « Montrer la semaine » la masque à l'accueil.

Puis **une carte** : l'élément principal du jour (illustration, nom, durée). Elle garde la même forme et
la même hauteur dans tous les états. L'état se lit en bas, à la place du bouton. Un tap
sur la carte, image comprise, ouvre la fiche de la séance. Les gestes tiennent sur une rangée en bas :
un bouton nommé, le **crayon** (« Modifier ») et le **carnet** (la note ; une puce dit qu'un mot est
déjà écrit). Tant qu'il reste à faire, le bouton dit l'action ; ensuite un simple mot dit l'état, et seul le
crayon permet de changer.

| État de la carte | Bouton ou état | À côté |
| --- | --- | --- |
| Séance prévue | « Ouvrir » : la fiche, d'où on la commence | crayon, carnet |
| Activité prévue | « Fait » | crayon, carnet |
| En cours : un tiret par exercice | « Reprendre » | carnet |
| Faite (« Faite », ou « Fait » pour une activité ; « Remplace ~~Renfo~~ » s'il y a lieu) | « ✓ Faite » ou « ✓ Fait » | carnet ; crayon s'il reste un choix |
| Arrêtée : un tiret par exercice, plein pour ceux qui sont faits | « Reprendre » le jour même, sinon « Fait » | crayon, carnet |
| Pas aujourd'hui, ou reportée (carte éteinte) | « Pas aujourd'hui », ou « À <jour> » | crayon, carnet |
| Rien de prévu | « + » : ajouter une séance ou une activité | carnet |

**Modifier** (le crayon) est le seul bouton pour changer d'avis. Il ouvre une feuille :

- « Remettre aujourd'hui », en premier, si la séance est retirée ou reportée.
- Activité faite : directement la feuille de « Fait », déjà remplie (durée, et distance pour un footing), avec
  « Pas fait » tout en bas. Si elle a pris la place d'une séance qui peut encore se reporter, la liste paraît
  d'abord.
- « Reporter à demain », même si demain porte déjà une séance ; ou « Reporter à <jour> », le premier
  jour libre de la semaine. Absent si rien ne convient.
- « Autre séance ou activité » : voir « Changer de séance ».
- « Pas aujourd'hui » : aucune question. La carte reste, éteinte ; « Remettre aujourd'hui » efface le geste. Le
  jour n'est jamais « manqué ».
- « Pas fait » : défait un « Fait » déclaré.

Sous la carte :

- les séances de chaque jour (`daily`, comme la mobilité quotidienne), en rangées ;
- un repli **« En plus, si tu veux · n »**, fermé : éléments secondaires du jour, pause bureau, test de
  la semaine, « Ajouter ». Une séance commencée ou à reprendre n'y est jamais cachée. Une fois
  l'élément principal fait : « C'est tenu pour aujourd'hui. Le reste est en plus. »

Une séance avec des étapes ouvre sa fiche (« Commencer », ou « Fait » pour la déclarer, avec un bandeau
« Annuler » pendant 6 s) ; faite, sa rangée montre « Fait », un tap dessus défait. Une activité non guidée
a seulement la bascule « Fait ».

**Navigation du bas** : **Accueil**, **Séances**, **Progrès** et **Paramètres**. Elle reste sur la page
d'un jour. Les autres pages ont un bouton rond ‹ en haut à gauche ; le geste retour d'Android marche
partout.

Un jour est **tenu** quand son élément principal est fait (séance, séance légère ou activité choisie à
sa place) ; un repos pour raison de santé ne compte pas, une pause bureau seule non plus. Une séance
arrêtée ne tient pas le jour : on peut ensuite la marquer « Fait ». Pas de série, pas de badge, pas de
comparaison.

## Changer de séance

« Autre séance ou activité » (dans « Modifier ») et « Ajouter » (sous la carte) ouvrent la même liste :
la version courte de la séance du jour si elle existe, les favorites et les récentes, puis le reste,
séances et activités mêlées. Pour un jour à venir, seulement des séances.

- Une séance choisie ouvre sa fiche ; on la commence de là. À la place de la séance prévue, elle
  s'inscrit « Remplace <titre> » ; par « Ajouter », elle vient en plus.
- Une activité ouvre une feuille : durée (la dernière valeur est reprise ; − et + par 5, ou touche le chiffre pour taper les minutes exactes), « Fait ». Le mot s'écrit ensuite, par le carnet.
  Pour le footing : un parcours connu à toucher, avec son tracé, ou une autre distance en km. Le
  « Fait » d'un footing prévu ouvre la même feuille ; rien n'est noté avant d'y toucher « Fait ».
- « Ajouter une activité » : son nom, puis la même feuille.

## Les séances

Onglet « Séances » : une grille illustrée (couverture, titre, durée). Les puces filtrent par type ; le
bouton **Trier** propose Programme, Alphabétique ou Récentes, et le choix est retenu. Les favorites
viennent toujours d'abord, marquées d'une étoile. On voit les séances du programme, de chaque jour et les
pauses ; le reste est sous « Autres séances · n ».

Dessous, le **Catalogue** d'exercices, replié par type ; le bouton **Filtrer** choisit une partie du corps.
Un tap ouvre la fiche de l'exercice, la même que dans une séance : se placer, bouger, vérifier, puis la
dose « Pour commencer ». Muscles, articulations, matériel et références sont repliés en bas.

La fiche d'une séance montre sa couverture, ses faits en tuiles, les étapes par phase, « Imprimer » en
bas, et « Commencer » toujours visible au pied (« Fait » à côté pour une séance qu'on peut déclarer).
Ouverte depuis un autre jour qu'aujourd'hui, elle n'a pas « Commencer ».

## Le calendrier

Le bouton rond en tête de l'accueil ou d'une page de jour. Une seule page :

- **Le programme** : son nom, la semaine en cours et un segment par semaine. Un tap déplie l'objectif, ce
  qui change cette semaine, « Chaque semaine » (une ligne par séance ou activité, ses jours, sa durée ; un
  tap ouvre la séance) et les règles. Lecture seule : il se modifie à l'ordinateur.
- **Le mois** : son nom à gauche, ‹ et › à droite. Chaque jour est une tuile avec l'icône de son
  élément principal : inversée = tenu, contour = aujourd'hui, contour tireté = pas ce jour-là. Un point
  signale un test. Un jour passé sans rien n'est jamais « manqué ».

Un tap sur un jour ouvre une feuille : ce qui est prévu ou fait, « Modifier » si ce jour peut changer, et
« Voir le jour › ».

## La page d'un jour

Même tête, même bande et même carte que l'accueil, pour un autre jour. Toucher un jour de la bande
remplace la page ; aujourd'hui ramène à l'accueil.

| Jour | Gestes |
| --- | --- |
| Passé, pas noté | « Fait » (déclaré à cette date) ; crayon : « Autre séance ou activité », « Pas faite » ; une note reste possible |
| À venir, prévu | crayon : « Reporter… », « Autre séance ou activité », « Autre jour » (« Ne change que ce jour. ») ; pas de « Commencer » |
| Fait | carnet ; la carte ouvre la fiche, dont la première rangée (« voir le détail ») mène à ce qui a été fait ; « Pas fait » si c'était déclaré |
| Retiré (« Pas ce jour-là ») | crayon : « Remettre ce jour-là », « Autre séance ou activité » |

Si le coach a répondu à une note de ce jour, une ligne « Le coach a répondu » ouvre Notes. Le bouton
« Imprimer » est une option : Paramètres → Impression → « Bouton « Imprimer » sur chaque jour »
(décoché par défaut).

Les autres séances et activités faites ce jour sont dessous. Hors programme (avant le début, après la
fin), la page ne montre que ce qui a été fait.

**Détail d'une entrée** : le titre, les faits, la note, puis les exercices et ce qui a été fait, avec, sous
un exercice, sa douleur et sa note s'il y en a.

## Faire une séance

1. Accueil : la carte du jour ouvre la fiche de la séance ; « Commencer » la lance. Avant de commencer,
   toucher un exercice montre ses images et ses consignes ; « ‹ Préc. » et « Suiv. › » passent de l'un à l'autre.
2. Un exercice à la fois. En haut, sur papier : la phase et la position, **•••** puis **ⓘ**, l'image et le
   nom. L'image se retourne selon le côté en cours. En bas, le panneau sombre : le côté en toutes
   lettres, un segment ou une pilule par passage, le chiffre, puis « ‹ Préc. », le rond (Play / Pause, ou
   la coche à toucher quand une série est faite) et « Suiv. › ». L'écran reste allumé ; son et vibration
   marquent la fin d'un segment. Un avertissement de prudence (`caution`) reste toujours visible.
   **ⓘ** met en pause et explique le geste : dose, comment se placer, comment bouger, quoi vérifier.
3. **Passer** : « Suiv. › », sans raison. L'exercice est noté « passé », sauf s'il était déjà
   fini : revenir dessus ne l'efface pas.
4. **Repos** : tout l'écran passe au citron ; le temps, la suite, « −15 s », « +15 s » et « Passer ». Le
   temps pour se placer est pris sur la fin du repos.
5. **Menu •••** : « Écrire une note » (plein écran), « Refaire l'exercice » (le premier passage reste fait,
   le second est noté en plus), « Toute la séance », « Arrêter la séance » (ce qui est fait est gardé), « Ajouter un tour » dans une séance en tours
   (le journal garde le nombre prévu et le nombre fait), et « Ajuster la dose » si le réglage
   est allumé dans Paramètres.
6. **Séance en tours** : les exercices s'enchaînent seuls, avec un court repos entre deux et un plus
   long entre les tours ; on ne touche l'écran que pour la pause. Paramètres → « Séance en tours »
   choisit l'affichage : la liste du tour, ou chaque exercice en grande image.
7. Fin de séance : la séance s'écrit au journal, puis un court écran de fête (« Bravo », parfois une citation) ; un tap le
   ferme et l'accueil montre la carte faite.

**Ajuster la dose** (••• pendant la séance et « Ajuster » sur la fiche de la séance, seulement si « Ajuster les doses sur le téléphone » est allumé dans Paramètres, décoché par défaut ; les ajustements déjà enregistrés continuent de s'appliquer) : « Cette fois »
(par défaut, vaut pour aujourd'hui seulement) ou « Les prochaines fois aussi » (sur ce téléphone,
tant que le programme ne change pas cette dose). « Rétablir la dose prévue » efface l'ajustement
qui s'applique.

**Arrêter et reprendre** : une séance arrêtée est écrite telle quelle ; la carte du jour dit
« Arrêtée », montre un tiret par exercice et propose « Reprendre ». Une séance
laissée ouverte (appli fermée) est retrouvée en cours le jour même, écrite seule un autre jour.

## Un imprévu

Pas le temps, fatigue, douleur : à l'accueil, le crayon (« Modifier ») : « Reporter »,
« Autre séance ou activité » ou « Pas aujourd'hui » (sans raison) ; voir plus haut. Pendant une séance : « Arrêter la séance » dans •••. Le programme et le
bundle ne changent jamais ; seul le journal garde la trace, sans culpabilité.

Un nouvel import de bundle ne touche jamais le journal : un imprévu reste comme historique, et une
séance décalée dont la séance a disparu du bundle ne s'affiche simplement plus.

Les conseils s'affichent sur une ligne, à leur ancre : dans l'écran de l'exercice pour un conseil
d'exercice, sur la vue de la séance pour un conseil de séance (jamais en popup pendant un
minuteur). Au plus 2 par exercice et 3 par séance, dans l'ordre soignant, moi, coach. Paramètres : on peut les masquer tous ou par source. Les avertissements de prudence (`caution`)
restent toujours affichés.

## Progrès, notes et tests

L'onglet **Progrès** tient en une page : **Le test de la semaine**, les **Tests clés** du programme (en
tuiles, avec une petite courbe), **Tous les tests**, puis la rangée **Notes**. Jamais de série ni de badge.

**Notes.** Le carnet de la carte écrit la note du jour, sans rien changer à l'état du jour ; sur une
séance faite, il garde la note de la séance. Elle peut porter une douleur de 0 à 10, ou viser un endroit
du corps suivi : mieux, pareil ou moins bien qu'avant, et une intensité. Tout est facultatif. La page
**Notes** range tout par jour, le plus récent ouvert ; « + » écrit celle d'aujourd'hui, « Voir ce jour »
ouvre la page du jour.

**Réponses du coach.** Sous une note, le coach peut avoir répondu ; la puce « Réponses du coach » ne montre
que celles-là. Si tu as modifié la note depuis, la réponse porte « Avant ta modification ». Elles arrivent
avec le bundle : publier l'appli, l'ouvrir une fois, puis envoyer le bundle.

**Tests.** De petits tests choisis à l'ordinateur (`data/reperes/`), un proposé par semaine, chacun avec
son chemin de paliers (sauf une mesure au mètre ruban). Un tap sur un test ouvre sa fiche : le résultat actuel en image, les paliers, ce que
le résultat change, comment faire, l'historique (dès deux résultats, une courbe des cinq derniers, puis la
liste complète). Ceux en pause sont repliés, avec leur raison.

**Bilan.** Une séance « bilan » enchaîne des tests : un écran par test (niveau à choisir, chiffre, chrono ou
mesure), « Passer » sans rien demander, et une fin qui résume ce qui a changé. Un test peut aussi être
prévu un jour précis du programme.

**Chrono d'un test.** Tu lances, tu as 5 s pour te mettre en place, le temps monte ; un toucher
n'importe où l'arrête. − et + corrigent le temps avant de valider.

**Gauche et droite.** Certains tests se notent des deux côtés : choisis un niveau pour G et un pour D.
Le niveau retenu est celui du côté le moins facile ; l'historique garde les deux.

**Bilan de départ.** Tant qu'il n'est pas fini, il prend la place de la carte du jour, la séance prévue
passe en rangée, et aucun test de la semaine n'est proposé. D'abord ce que tu fais d'habitude, sans
essayer : une version par exercice (et combien), « Passer » ou « Je ne sais pas ». Puis quelques essais : un
échauffement en mouvement, puis chaque test sur place.

Pour noter un résultat :

- « Noter » : la question, un niveau à choisir, un nombre ou un chrono ; la date (aujourd'hui par défaut, jamais le futur) et un mot si on veut. À faire à
  chaud, sans forcer ; si ça fait mal, on ne le fait pas. Un seul résultat par test et par jour : en
  prendre un autre ce jour-là le remplace (la feuille le dit).
- Toucher une ligne de l'historique la corrige (valeur, date) ou l'efface ; l'effacement part aussi à
  l'ordinateur à la prochaine synchronisation.
- Un résultat noté quand le test était d'une autre nature s'affiche avec son texte d'origine et
  « (ancienne mesure) » ; il ne compte pas comme palier atteint.
- Un palier atteint le reste, même après une moins bonne semaine. Un test non fait revient
  simplement plus tard : jamais « en retard ».
- Le jour du relevé, la carte dit ce que le résultat décide (« Ce que ça change : … »). Rien ne change
  tout seul : la décision se prend avec le coach, dans le studio.
- Le poids se note en kilos, avec la date, l'heure et une case « À jeun » ; le chemin compte ce qui est parti depuis le premier relevé.
- Le tour de taille se note en centimètres, à la virgule près. Il n'a pas de paliers : sa fiche montre le dernier
  résultat, puis la courbe. Les lignes en pointillé sont des repères choisis à l'ordinateur ; aucun mot ne juge une hausse ou une baisse.
  Si une pesée est aussi à faire, elle est proposée d'abord ; le tour de taille vient ensuite, et se note à tout moment depuis Progrès.
- Un test en pause est montré avec sa raison et n'est jamais proposé.

## Exporter le journal

Paramètres → Téléphone, ligne « Journal » → « Exporter » : le journal est écrit dans `Download/SportStudio` si ce dossier
est choisi, sinon partagé ou téléchargé. La ligne dit la date du dernier export, puis
« Journal à jour » ou le nombre d'entrées à exporter (une entrée effacée après un export compte aussi).
Le journal ne vit
que sur ce téléphone : l'exporter de temps en temps en garde une copie. « Copier pour le tableau »,
sous « Autres actions », copie les séances faites une par ligne (`| date | séance | douleur | note |`) pour
les coller dans un carnet. Sur l'ordinateur,
`pnpm pull` (USB) le ramène dans `data/journal/`, ou le déposer sur la page `pnpm share`. Format : voir
[donnees.md](donnees.md#journal-téléphone).

Son et vibration se règlent dans Paramètres (groupe « Séance », des bascules), le thème dans le groupe « Affichage » :
Système (par défaut), Sombre ou Clair.

« Voix » (coupée par défaut) : le téléphone dit le nom de l'exercice, la dose, le côté, le repos et la
suite. Elle utilise une voix française installée sur l'appareil, sans réseau ; s'il n'y en a pas, l'écran
le dit. « Essayer la voix » la fait entendre.

« Ajouter un rappel au calendrier » : choisir les jours et l'heure ; l'appli prépare un fichier d'agenda
(`.ics`) répété chaque semaine, avec une alarme. C'est l'agenda qui sonne : une appli web sans serveur ne
sait pas programmer une notification une fois fermée. Pour changer d'heure, supprimer l'ancien rappel
dans l'agenda, puis en ajouter un autre.

« Sonorité » (sous « Son ») : **Bois** (par défaut), **Cloche** ou **Doux** ; un tap la fait entendre.

Le thème choisi est gardé sur le téléphone et appliqué dès l'ouverture ; la couleur de la barre du
navigateur suit.
