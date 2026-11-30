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

- écran Données (accueil → « Séances » → « Données »), « Importer un bundle », choisir le fichier ; ou
- dans Fichiers, ouvrir le zip : *Partager* puis *Sport Studio*. Le fichier reçu s'affiche, un tap
  sur « Importer » le valide.

Un fichier invalide est refusé avec un message ; rien n'est écrasé. Le journal est conservé.

## L'accueil : une carte pour le jour

En haut, le mois et la date, puis la bande de la semaine (une icône de type par jour, le jour
choisi en évidence). Un tap sur un jour ouvre ce jour. Dessous, **une carte** : l'élément principal
du jour (icône, nom, « 35 min · 9 exercices · matériel »). Elle n'a qu'un bouton plein.

| État de la carte | Bouton plein | Gestes dessous |
| --- | --- | --- |
| Prévue | « Commencer » (activité : « C'est fait ») | « Pas aujourd'hui », « Voir », « Autre chose » |
| En cours | « Reprendre » | |
| À enregistrer | « Enregistrer » | |
| Faite (carte inversée) : « Faite · 32 min · 9 exercices sur 9 » | | « Ajouter une note » |
| Arrêtée : « Arrêtée · 12 min · 4 exercices sur 9 » | « Reprendre à l'exercice 5 » | « Ajouter une note » |
| Pas aujourd'hui (barrée) | | « Finalement, je la fais » |
| Activité (« Footing · Fait · 40 min · à la place de Renfo ») | | « Ajouter une note » |
| Rien de prévu | | « Autre chose » |

Un jour passé ou à venir montre la même carte, en lecture : « Voir » seulement.

- **Pas aujourd'hui** : un tap, aucune question. La carte reste, barrée ; « Finalement, je la fais »
  efface le geste. Le jour n'est jamais « manqué ». Si l'élément remplacé peut aller plus tard dans
  la semaine, une ligne propose « La mettre <jour> » ; « <Jour> est libre » dit pourquoi.
- **Voir** : la séance du jour, d'où l'on commence.
- **Ajouter une note** : un mot facultatif, plus la douleur de 0 à 10 si on veut. Au-delà de 3,
  seule la ligne « En cas de doute, voir avec le soignant. » s'affiche.
- Sous la carte : les éléments secondaires du jour (« Voir », « Fait »), et une petite carte par
  séance rapide, **Pause bureau** : deux points (l'idéal du jour), « Voir », « Fait ». Pas de
  minuteur ; c'est un plus, sans reproche en dessous ou au-dessus de deux, et une pause bureau
  seule ne tient pas un jour.
- Pied : **Programme** et **Séances**. Dans Séances : le **Journal** et les **Données** (import,
  export, réglages). La version de l'appli est en minuscule dans un coin. Plus de barre en bas ni
  de repli « Plus » ; chaque écran a un lien « Accueil » en tête.

Il n'y a plus de ligne de jours tenus à l'accueil ni de semaine « 2/4 ». Un jour est **tenu**
quand son élément principal est fait (séance, séance légère ou activité choisie à sa place) ; un
repos pour raison de santé ne compte pas. Pas de série, pas de badge, pas de comparaison.

## Autre chose

« Autre chose » ouvre une liste : **Plus court** (la version courte de la séance du jour, si elle
existe), **Récents et favoris**, **Tout** (séances et activités mêlées), et **Ajouter une
activité**. La puce **★ Favoris** filtre.

- Une séance choisie ouvre « Voir » ; on la commence de là. Faite à la place de la séance prévue,
  elle s'inscrit « à la place de <titre> ».
- Une activité ouvre une feuille : durée (pré-remplie avec la dernière valeur), un mot
  facultatif, « C'est fait ». Pour une activité inconnue : « Ajouter une activité », son nom, puis
  la même feuille.

## Les séances

« Séances » (pied de l'accueil) : la bibliothèque, par groupes de type, avec les favoris. Un tap
ouvre la séance. En bas : Journal et Données.

## Le programme à l'avance

« Programme » : de la semaine en cours à la dernière, par jour les séances et activités prévues
(l'élément principal d'abord, « optionnel » sur les autres, « Repos » sinon) ; « changé » sur un jour
dont une séance change cette semaine-là. Un tap ouvre la séance. Lecture seule, sans dose.
Programme fini : « Programme terminé. »

## Faire une séance

1. Accueil : la carte du jour.
2. « Commencer » : une étape à la fois, une seule action principale. En haut, la frise des étapes ;
   puis le nom, la posture et le minuteur dans un anneau (pas d'anneau pour les répétitions), avec
   la série et le côté (G / D). L'écran reste allumé ; son et vibration marquent la fin d'un
   segment. Un avertissement de prudence (`caution`) reste toujours visible, et « Ensuite » aussi.
3. Sous l'action principale : « Passer » (raison en un tap) et, pendant le repos, « Passer le
   repos », et « Imprévu » (un tap : met en pause et ouvre la feuille Imprévu — les raisons, puis
   son, vibration et « Terminer la séance »). Le bouton « Consignes » déplie les consignes et les conseils de l'étape, à la place
   de l'image de posture. Au-delà de 3 sur 10 de douleur, on passe
   l'étape, pas la séance.
4. En fin de séance : les faits (durée, étapes faites), les jours tenus de la semaine et du mois
   (la séance comprise), douleur de 0 à 10, note facultative, enregistrement.

Une dose peut être ajustée étape par étape ; l'ajustement est noté au journal.

## Un imprévu

Pas le temps, fatigue, douleur : à l'accueil, « Pas aujourd'hui » (un tap, sans raison) ou « Autre
chose » ; voir plus haut. Le programme et le bundle ne changent jamais ; seul le journal garde la
trace, sans culpabilité.

Pendant une séance, « Imprévu » reste disponible (feuille décrite ici) :

**Pendant** : « Imprévu » met la séance en pause et ouvre la même feuille (raisons, puis son,
vibration et « Terminer la séance »). Un choix clôt la séance en
cours **sans l'enregistrer** ; l'imprévu garde le nombre d'étapes faites. Pas de séance légère si une
étape a été passée avec plus de 3 sur 10 de douleur. « Terminer la séance » reste le moyen de
garder ce qui a été fait.

**Hors programme** (séance choisie dans « Séances » ou séance commencée un autre jour et reprise
aujourd'hui) : seulement « Laisser tomber » (ou « Repos » pour la santé).

Un nouvel import de bundle ne touche jamais le journal : un imprévu reste comme historique, et une
séance décalée dont la séance a disparu du bundle ne s'affiche simplement plus.

Les conseils s'affichent sur une ligne, à leur ancre : dans l'écran de l'exercice pour un conseil
d'exercice, sur la vue de la séance pour un conseil de séance (jamais en popup pendant un
minuteur). Au plus 2 par exercice et 3 par séance, dans l'ordre soignant, moi, coach. Écran
Données : on peut les masquer tous ou par source. Les avertissements de prudence (`caution`)
restent toujours affichés.

## Exporter le journal

Écran Données, « Exporter le journal » : un fichier `journal-AAAA-MM-JJ.json` est partagé ou
téléchargé. L'écran indique le nombre d'entrées et la date du dernier export. Le journal ne vit
que sur ce téléphone : l'exporter de temps en temps en garde une copie. Sur l'ordinateur,
`pnpm pull` (USB) le ramène dans `data/journal/`, ou le déposer sur la page `pnpm share`. Format : voir
[donnees.md](donnees.md#journal-téléphone).

Son et vibration se règlent dans le même écran (« Réglages »), ainsi que l'affichage :
Système (par défaut), Sombre ou Clair. Un seul thème, « Studio calme », aux encres franches pour
rester lisible en plein jour.

Le choix est gardé sur le téléphone et appliqué dès l'ouverture ; la couleur de la barre du
navigateur suit.
