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

- Paramètres → Données → « Importer » (Chrome sur Android) : la première fois, choisir le dossier
  `Download/SportStudio`. Ensuite, un tap prend le dernier fichier. À l'ouverture, si l'accès est
  encore permis, l'appli importe et dépose le journal d'elle-même. Un fichier plus ancien ou invalide
  ne remplace jamais le bon. Sans accès aux dossiers, le même bouton fait choisir le fichier.
  Sous la date, la ligne dit où on en est : « Données à jour », « Nouvelles données » (« Importer »
  devient le bouton plein), « Aucun fichier trouvé », ou « Pas encore vérifié » quand le téléphone
  redemande l'accès au dossier : un appui sur « Importer » vérifie. L'état est revu à l'ouverture, au
  retour dans l'appli et en arrivant sur Paramètres ; ou
- Paramètres → « Autres actions » → « Importer un autre fichier » ; ou
- dans Fichiers, ouvrir le zip : *Partager* puis *Sport Studio*. Le fichier reçu s'affiche, un tap
  sur « Confirmer » le valide.

Un fichier invalide est refusé avec un message ; rien n'est écrasé. Le journal est conservé.

## L'accueil : une carte pour le jour

En haut, la date, puis la bande de la semaine (une icône de type par jour, le jour
choisi en évidence). Un tap sur un autre jour ouvre la **page de ce jour** ; l'onglet **Progrès** ouvre le calendrier. Dessous, **une carte** : l'élément principal
du jour (illustration, nom, « 35 min · matelas »). Elle n'a qu'un bouton plein, à l'encre, et garde
la même forme et la même hauteur une fois la séance faite ou arrêtée : l'état se lit à côté de
« Séance du jour ». Un tap sur la carte, image comprise, ouvre la fiche de la séance. En haut à
droite, le carnet ouvre la note ; un point dessus dit qu'il y en a déjà une.

| État de la carte | Bouton plein | Gestes dessous |
| --- | --- | --- |
| Prévue | « Commencer » : ouvre la fiche de la séance, d'où on la lance (activité : « C'est fait ») | ⇄ « Modifier » |
| En cours | « Reprendre » | |
| Faite : « Faite », puis « 32 min » | | le carnet |
| Arrêtée : « Arrêtée », puis « Exercice 4 sur 9 » | « Reprendre » | ⇄ « Modifier », le carnet |
| Pas aujourd'hui ou reportée (atténuée) | | ⇄ « Modifier » |
| Activité : « Fait », « 40 min », « Remplace ~~Renfo~~ » | | le carnet |
| Rien de prévu | | « Autre chose » |

**Modifier** (⇄) est le seul bouton pour changer d'avis. Il ouvre une feuille de trois choix : « Reporter à demain » (ou « Reporter à <jour> » : le premier jour libre de la semaine ; absent s'il n'y en a pas), « Changer de séance » (la liste « Autre chose ») et « Pas aujourd'hui ». Sur une séance retirée ou reportée, la même feuille propose « Remettre aujourd'hui » à la place de « Pas aujourd'hui ».

Un jour passé ou à venir a sa propre page (voir « Le calendrier »).

- **Pas aujourd'hui** (dans « Modifier ») : aucune question. La carte reste, atténuée ; « Modifier » →
  « Remettre aujourd'hui » efface le geste, « Reporter à <jour> » la place au premier jour libre de
  la semaine. Le jour n'est jamais « manqué ».
- **Note** (le carnet) : un mot facultatif, plus la douleur de 0 à 10 si on veut. Au-delà de 3,
  seule la ligne « En cas de doute, voir avec le soignant. » s'affiche.
- Sous la carte : les « Petits plus » (séances marquées `daily`, comme la mobilité quotidienne), puis
  un repli **« En plus, si tu veux · n »**, fermé : éléments secondaires du jour, pause bureau, test de
  la semaine, « Ajouter ». Une séance commencée ou à reprendre n'y est jamais cachée. Une fois
  l'élément principal fait : « C'est tenu pour aujourd'hui. Le reste est en plus. »
- Une séance avec des étapes ouvre sa fiche (« Commencer » ou « Déjà fait », bandeau « Annuler »
  pendant 6 s à l'accueil) ; faite, sa rangée montre « Fait », un tap dessus défait. Une activité non
  guidée garde la bascule « Fait ». Une pause bureau seule ne tient pas un jour.
- **Le test de la semaine**, dans ce repli s'il y en a un : un tap ouvre directement la saisie (voir « Mes tests »).
- Navigation du bas : **Accueil**, **Séances**, **Progrès** et **Paramètres** (un seul écran en groupes :
  **Téléphone** — synchroniser, importer, exporter, sur place ; **Séance** — son, vibration, minuteur,
  ajuster les doses, conseils ; **Affichage** — thème ; **Impression** — fiches séance, calendrier
  du mois, fiche du jour). Pas d'en-tête d'appli ; la version se lit dans Paramètres. Plus de barre en bas ni
  de repli « Plus » ; chaque écran a un lien de retour en tête (« Accueil », ou « Retour » vers
  la page du jour quand une séance ou « Autre chose » est ouverte pour un autre jour).

Il n'y a plus de ligne de jours tenus à l'accueil ni de semaine « 2/4 ». Un jour est **tenu**
quand son élément principal est fait (séance, séance légère ou activité choisie à sa place) ; un
repos pour raison de santé ne compte pas. Une séance arrêtée ne tient pas le jour : on peut alors la marquer « Je l'ai faite ». Pas de série, pas de badge, pas de comparaison.

## Autre chose

« Autre chose » ouvre une liste : **Plus court** (la version courte de la séance du jour, si elle
existe), **Récents et favoris**, **Tout** (séances et activités mêlées), et **Ajouter une
activité**. La puce **★ Favoris** filtre.

- Une séance choisie ouvre la séance ; on la commence de là. Faite à la place de la séance prévue,
  elle s'inscrit « remplace <titre> ».
- Une activité ouvre une feuille : durée (pré-remplie avec la dernière valeur), un mot
  facultatif, « C'est fait ». Pour une activité inconnue : « Ajouter une activité », son nom, puis
  la même feuille.

## Les séances

Onglet « Séances » : les **Séances** en grille
illustrée (couverture, titre, « durée · exos ») : les puces filtrent par type, les favorites
viennent d'abord, marquées d'une étoile. On voit celles du programme, de chaque jour et les pauses ;
le reste est sous « Autres séances · n ». Dessous, les **Exercices** du catalogue importé, repliés
par type ; un tap ouvre la fiche de l'exercice (postures, repères, dose de départ, muscles avec
leur silhouette face / dos, articulations), en lecture seule.

La fiche d'une séance montre sa couverture, trois repères (durée, exercices, matériel), les étapes
par phase et « Commencer ». Ouverte depuis un autre jour qu'aujourd'hui, elle se lit sans
« Commencer ». Le calendrier s'ouvre par le bouton en tête de l'accueil, les données sont sous Paramètres.

## Le calendrier

Le bouton calendrier en tête de l'accueil. Une seule page :

- **Cette semaine** (s'il y a un programme) : « 3 jours tenus sur 4 prévus », une barre d'un segment
  par jour prévu, et « Et 1 jour en plus » pour un jour tenu hors programme. Ni série, ni badge.
- **Le mois** : son nom à gauche, ‹ et › à droite (d'un mois à l'autre, du début du programme à sa fin, douze
  semaines de marge au plus de chaque côté). Les jours sont des tuiles ; aujourd'hui est la tuile
  inversée. Chaque jour porte l'icône de son élément principal : pastille pleine = fait, contour =
  prévu, contour tireté = pas ce jour-là, rien = rien de prévu. Un jour passé sans rien n'est
  jamais « manqué ». Un tap ouvre la page du jour.
- **À venir** : les sept prochaines lignes ; « Voir la suite » montre le reste.
- **Fait** : du plus récent au plus ancien.
- Sur un autre mois, ces listes sont celles de ce mois : un mois passé ne montre que « Fait »,
  un mois à venir que ses jours prévus.
- Sur un mois passé, la régularité en une phrase (« 5 jours tenus en novembre »), puis « Voir le programme »
  (semaine en cours, objectif) vers la page Programme.


## La page d'un jour

Un tap sur un jour du calendrier ou de la bande ouvre `Jeudi 3 décembre` : la même carte que
l'accueil, avec les gestes qui ont du sens pour ce jour.

| Jour | Gestes |
| --- | --- |
| Passé, prévu | « Faite » (déclarée à cette date), « Pas faite », « Autre chose » ; une note reste possible sans séance faite |
| À venir, prévu | « Modifier » : « Reporter… », « Changer de séance », « Pas ce jour-là » (« Ne change que ce jour. ») ; pas de « Commencer » |
| Fait | le carnet pour la note ; la carte ouvre la fiche de la séance, dont la première rangée mène au détail ; pour une séance déclarée, « Modifier » : « Marquer non faite » |
| Pas ce jour-là | « Modifier » : « Reporter… » (jour à venir), « Changer de séance », « Remettre ce jour-là » |

Le bouton « Imprimer » de ce jour est une option : Paramètres → Impression → « Bouton « Imprimer »
sur chaque jour » (décoché par défaut).

Sous la carte, « Aussi ce jour-là » : les autres séances et activités faites ce jour. Hors
programme (avant le début, après la fin), la page ne montre que ce qui a été fait.

**Détail d'une entrée** : depuis la fiche de la séance d'un jour fait, on lit le titre, « 40 min · douleur 2/10 · 7
faites, 1 passée », la note, puis les exercices et ce qui a été fait, avec, sous un exercice, sa
douleur (« douleur 3/10 ») et sa note s'il y en a. Un exercice passé sans raison dit seulement
« passée ». C'est l'ancien Journal, rangé par jour dans Progrès.

## Le programme

« Programme » (pied de l'accueil) : l'objectif et la semaine (« semaine 2 sur 4 »), puis
« Chaque semaine » : une ligne par séance ou activité de la semaine type, ses jours (« lun, jeu »)
et sa durée ; un tap ouvre la séance. « Ce qui change » : une ligne par semaine qui modifie une
dose (« Planche 2 × 40 s »). Puis les règles. Programme fini : « Programme terminé le 27 déc. » et
les règles seulement. Lecture seule : « Se modifie à l'ordinateur. »

## Faire une séance

1. Accueil : la carte du jour, puis « Commencer ».
2. Une étape à la fois. En haut, sur papier : la phase et la position (« Corps · 2 / 5 »), **ⓘ**
   (dose prévue, consignes et conseils), la posture et le nom. En bas, le panneau sombre : la
   série et le côté en cours avec un segment par passage (coché = fait), le chiffre, puis « ‹ Préc. », le rond (Play / Pause, ou la coche
   à toucher quand une série est faite) et « Suiv. › ». L'écran reste allumé ; son et vibration marquent
   la fin d'un segment. Un avertissement de prudence (`caution`) reste toujours visible.
3. **Passer** : « Suiv. › », sans raison. L'exercice est noté « passé », sauf s'il était déjà
   fini : revenir dessus ne l'efface pas.
4. **Repos** : tout l'écran change de couleur ; le temps, la suite, « −15 s », « +15 s » et « Passer ».
5. **Menu •••** : un champ de note pour l'exercice en cours, « Refaire l'exercice », « Toute la
   séance », « Arrêter la séance » (ce qui est fait est gardé), « Ajouter un tour » dans une séance en tours
   (le journal garde le nombre prévu et le nombre fait), et « Ajuster la dose » si le réglage
   est allumé dans Paramètres.
6. **Séance en tours** : les exercices s'enchaînent seuls, avec un court repos entre deux et un plus
   long entre les tours ; on ne touche l'écran que pour la pause. Paramètres → « Séance en tours »
   choisit l'affichage : la liste du tour, ou chaque exercice en grande image.
7. Fin de séance : la séance s'écrit au journal, puis un court écran de fête (« Bravo » ou une citation) ; un tap le ferme et l'accueil montre la
   carte faite.

**Ajuster la dose** (••• pendant la séance et « Ajuster » sur la fiche de la séance, seulement si « Ajuster les doses sur le téléphone » est allumé dans Paramètres, décoché par défaut ; les ajustements déjà enregistrés continuent de s'appliquer) : « Cette fois »
(par défaut, vaut pour aujourd'hui seulement) ou « Les prochaines fois aussi » (sur ce téléphone,
tant que le programme ne change pas cette dose). « Rétablir la dose prévue » efface l'ajustement
qui s'applique.

**Arrêter et reprendre** : une séance arrêtée est écrite telle quelle ; la carte du jour dit
« Arrêtée · 4 sur 9 » et propose « Reprendre ». Une séance
laissée ouverte (appli fermée) est retrouvée en cours le jour même, écrite seule un autre jour.

## Un imprévu

Pas le temps, fatigue, douleur : à l'accueil, ⇄ « Modifier » : « Reporter », « Changer de
séance » ou « Pas aujourd'hui » (sans raison) ; voir plus haut. Pendant une séance : « Arrêter la séance » dans •••. Le programme et le
bundle ne changent jamais ; seul le journal garde la trace, sans culpabilité.

Un nouvel import de bundle ne touche jamais le journal : un imprévu reste comme historique, et une
séance décalée dont la séance a disparu du bundle ne s'affiche simplement plus.

Les conseils s'affichent sur une ligne, à leur ancre : dans l'écran de l'exercice pour un conseil
d'exercice, sur la vue de la séance pour un conseil de séance (jamais en popup pendant un
minuteur). Au plus 2 par exercice et 3 par séance, dans l'ordre soignant, moi, coach. Paramètres : on peut les masquer tous ou par source. Les avertissements de prudence (`caution`)
restent toujours affichés.

## Progrès, notes et tests

L'onglet **Progrès** s'ouvre sur deux tuiles : **Programme** (« 1 / 4 semaines ») et **Tests** (celui
de la semaine). Dessous, le mois (« 6 jours tenus », ‹ › pour changer de mois ; toucher un jour ouvre sa
page, aujourd'hui ramène à l'accueil), puis la rangée **Notes**. Jamais de série ni de badge.

**Notes.** Le carnet de la carte écrit la note du jour, sans rien changer à l'état du jour (pas d'imprévu) ;
sur une séance faite, il garde la note de la séance. « Mes notes » les liste toutes, de la plus récente
à la plus ancienne ; un tap ouvre la page du jour ; « Noter pour aujourd'hui » en ajoute une.

**Mes tests.** De petits tests choisis à l'ordinateur (`data/reperes/`), un par semaine, chacun avec son
chemin de paliers. L'accueil propose celui de la semaine ; « Mes tests » les range par partie (Force,
Gestes, Souplesse, Mesures, puis « En pause » avec sa raison). Un tap sur un test ouvre sa fiche : le
résultat actuel en image, les paliers, ce que le résultat change, comment faire, l'historique
(dès deux résultats, une courbe des cinq derniers, puis la liste complète).

**Bilan.** Une séance « bilan » enchaîne des tests : un écran par test (vignettes à choisir, chiffre,
chrono ou mesure), « Je passe » sans rien demander, et une fin de bilan qui résume ce qui a été noté.
« Mes tests » dit « Prochain bilan » avec sa date. Un test peut aussi être prévu un jour précis du
programme.

**Chrono d'un test.** Tu lances, tu as 5 s pour te mettre en place, le temps monte ; un toucher
n'importe où l'arrête. − et + corrigent le temps avant de valider.

**Gauche et droite.** Certains tests se notent des deux côtés : choisis un niveau pour G et un pour D.
Le niveau retenu est celui du côté le moins facile ; l'historique garde les deux.

**Bilan de départ.** Tant qu'il manque, l'accueil le propose (« Bilan de départ » · 25 min ; sans
programme, à la place de la carte du jour) et aucun test de la semaine n'est proposé. D'abord ce que tu
fais d'habitude, sans essayer : une version par exercice (et combien), « Jamais essayé » ou « Je ne sais
pas ». Puis quelques essais : un échauffement en mouvement, puis chaque test sur place. « Mes tests »
montre ensuite ton niveau par exercice.

**Réponses du coach.** Sous une note, le coach peut avoir répondu (« Réponse du coach ») ; « Progrès »
annonce les réponses nouvelles. Si tu as modifié la note depuis, la réponse porte « Avant ta
modification ». Elles arrivent avec le bundle : publier l'appli, l'ouvrir une fois, puis envoyer le bundle.

- « Noter » : la question, des vignettes à choisir si le test a des images, sinon un nombre ou une
  liste de marches ; la date (aujourd'hui par défaut, jamais le futur) et un mot si on veut. À faire à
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
- Le poids se note en kilos ; le chemin compte ce qui est parti depuis le premier relevé.
- Un test en pause est montré avec sa raison et n'est jamais proposé.

## Exporter le journal

Paramètres → Journal → « Exporter » : le journal est écrit dans `Download/SportStudio` si ce dossier
est choisi, sinon partagé ou téléchargé. La ligne dit la date du dernier export, puis
« Journal à jour » ou le nombre d'entrées à exporter (une entrée effacée après un export compte aussi).
Le journal ne vit
que sur ce téléphone : l'exporter de temps en temps en garde une copie. « Copier pour le tableau »,
sous « Autres actions », copie les séances faites une par ligne (`| date | séance | douleur | note |`) pour
les coller dans un carnet. Sur l'ordinateur,
`pnpm pull` (USB) le ramène dans `data/journal/`, ou le déposer sur la page `pnpm share`. Format : voir
[donnees.md](donnees.md#journal-téléphone).

Son et vibration se règlent dans Paramètres (groupe « Séance », des bascules), le thème dans le groupe « Affichage » :
Système (par défaut), Sombre ou Clair. Un seul thème, « Studio calme », aux encres franches pour
rester lisible en plein jour.

« Voix » (coupée par défaut) : le téléphone dit le nom de l'exercice, la dose, le côté, le repos et la
suite. Elle utilise une voix française installée sur l'appareil, sans réseau ; s'il n'y en a pas, l'écran
le dit. « Essayer la voix » la fait entendre.

« Ajouter un rappel au calendrier » : choisir les jours et l'heure ; l'appli prépare un fichier d'agenda
(`.ics`) répété chaque semaine, avec une alarme. C'est l'agenda qui sonne : une appli web sans serveur ne
sait pas programmer une notification une fois fermée. Pour changer d'heure, supprimer l'ancien rappel
dans l'agenda, puis en ajouter un autre.

« Sonorité » (sous « Son ») : **Bois** (par défaut), **Cloche** ou **Doux** ; un tap la fait entendre.

« Minuteur » : **Chiffres** (par défaut : grands chiffres et fine barre) ou **Anneau** (les
chiffres dans un anneau qui se vide). Le reste de l'écran de séance ne change pas.

Le choix est gardé sur le téléphone et appliqué dès l'ouverture ; la couleur de la barre du
navigateur suit.
