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

- écran Données (accueil, « Plus »), « Importer un bundle », choisir le fichier ; ou
- dans Fichiers, ouvrir le zip : *Partager* puis *Sport Studio*. Le fichier reçu s'affiche, un tap
  sur « Importer » le valide.

Un fichier invalide est refusé avec un message ; rien n'est écrasé. Le journal est conservé.

## Ce qui compte

En tête de l'accueil : l'objectif du programme, puis les séances **clés** de la semaine (l'élément
principal de chaque jour, coché quand il est tenu). Le reste est **optionnel** : un élément
optionnel porte la mention « optionnel », et ne pas le faire ne change rien.

Puis une ligne factuelle : « 3 jours tenus cette semaine, 11 ce mois ». Un jour est **tenu** quand
son élément principal est fait (séance, séance légère choisie à sa place, activité cochée
« Fait »). Un repos pour raison de santé ne compte pas. Un jour de repos compte s'il porte
une activité ou une séance autre qu'une pause bureau (une pause bureau seule, faite ou déclarée,
ne tient pas un jour). Pas de série, pas de badge, pas de comparaison : la ligne disparaît
quand il n'y a encore rien à compter.

Une clé passée de la semaine pas faite (et sans imprévu) : un tap sur son jour, puis « Imprévu »
ouvre les mêmes choix qu'en dessous, datés de ce jour-là (décaler après aujourd'hui, repos santé,
laisser tomber ; jamais de séance légère pour un jour passé).

## Accueil simple et « Plus »

L'accueil montre seulement l'essentiel : la séance en cours, ce qui compte, la semaine et le jour
choisi (« Commencer », « Imprévu »). Tout le reste est replié sous **« Plus »**, en bas :

- **Programme à l'avance** : de la semaine en cours à la dernière (« Semaine 2/4 · du 09/11 »),
  par jour les séances et activités prévues (l'élément principal d'abord, « optionnel » sur les
  autres, « Repos » sinon) ; « changé » sur un jour dont une séance change cette semaine-là. Un
  tap ouvre la séance. Lecture seule, sans dose. Programme fini : « Programme terminé. » ;
- **Accès rapide**, **Toutes les séances** ;
- **Derniers jours** et **Tout le journal** ;
- **Données** (import, export, réglages).

« Plus » reste ouvert ou fermé comme on l'a laissé. Sans programme, il est ouvert d'office. Il
n'y a plus de barre en bas : Journal, Données, Séance et Programme ont un lien « Accueil » en tête.

## Faire une séance

1. Accueil : la semaine, puis la séance du jour (un tap).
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

Pas le temps, fatigue, douleur : un imprévu se note en deux taps (raison, puis choix), sans
culpabilité. Le programme et le bundle ne changent jamais ; seul le journal garde la trace.

**Avant** : sur la séance du jour pas encore faite, le bouton « Imprévu » (le principal reste
« Commencer ») ouvre la feuille. Raison : « Pas le temps », « Fatigue », « Santé / douleur »,
« Autre ». Choix :

- « Décaler à <jour> » : un jour après aujourd'hui, dans la même semaine, sans séance prévue ;
  si la séance est elle-même une charge dure sur les jambes, jamais à moins de 48 h d'une autre.
  Dimanche, plus rien à décaler.
- « Séance légère : <titre> » : une séance marquée légère dans le studio, avec au moins une étape
  ce jour-là (au plus 3 propositions).
  Absente si la raison est « Santé / douleur ».
- « Repos » (raison santé : noté, le jour ne compte pas comme tenu) ou « Laisser tomber » (autres
  raisons).

La raison santé affiche seulement « En cas de doute, voir avec le soignant. ». Une fois posé, la
carte du jour montre l'issue (« Décalée à jeudi », « Repos noté », « Laissée », « Remplacée par … »)
et un bouton « Annuler » qui efface l'imprévu (aujourd'hui ou un jour passé de la semaine ; pas
pour une séance décalée déjà faite à son nouveau jour). Le jour n'est jamais
marqué « manqué » : il est « changé ».

**Pendant** : « Imprévu » met la séance en pause et ouvre la même feuille (raisons, puis son,
vibration et « Terminer la séance »). Un choix clôt la séance en
cours **sans l'enregistrer** ; l'imprévu garde le nombre d'étapes faites. Pas de séance légère si une
étape a été passée avec plus de 3 sur 10 de douleur. « Terminer la séance » reste le moyen de
garder ce qui a été fait.

**Hors programme** (accès rapide, « Toutes les séances », ou séance commencée un autre jour et
reprise aujourd'hui) : seulement « Laisser tomber » (ou
« Repos » pour la santé).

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
