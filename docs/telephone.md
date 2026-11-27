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

Sur l'ordinateur, `pnpm compile` écrit `data/build/bundle.zip`. Le copier sur le téléphone, puis :

- écran Données, « Importer un bundle », choisir le fichier ; ou
- dans Fichiers, ouvrir le zip : *Partager* puis *Sport Studio*. Le fichier reçu s'affiche, un tap
  sur « Importer » le valide.

Un fichier invalide est refusé avec un message ; rien n'est écrasé. Le journal est conservé.

## Faire une séance

1. Accueil : la semaine, puis la séance du jour (un tap).
2. « Commencer » : une étape à la fois, un grand minuteur, une seule action principale. L'écran
   reste allumé ; son et vibration marquent la fin d'un segment.
3. « Passer » une étape demande la raison en un tap. Au-delà de 3 sur 10 de douleur, on passe
   l'étape, pas la séance.
4. En fin de séance : douleur de 0 à 10, note facultative, enregistrement.

Une dose peut être ajustée étape par étape ; l'ajustement est noté au journal.

## Exporter le journal

Écran Données, « Exporter le journal » : un fichier `journal-AAAA-MM-JJ.json` est partagé ou
téléchargé. L'écran indique le nombre d'entrées et la date du dernier export. Le journal ne vit
que sur ce téléphone : l'exporter de temps en temps en garde une copie. Format : voir
[donnees.md](donnees.md#journal-téléphone).

Son et vibration se règlent dans le même écran (« Réglages »).
