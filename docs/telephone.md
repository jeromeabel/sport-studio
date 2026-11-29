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

- écran Données, « Importer un bundle », choisir le fichier ; ou
- dans Fichiers, ouvrir le zip : *Partager* puis *Sport Studio*. Le fichier reçu s'affiche, un tap
  sur « Importer » le valide.

Un fichier invalide est refusé avec un message ; rien n'est écrasé. Le journal est conservé.

## Faire une séance

1. Accueil : la semaine, puis la séance du jour (un tap).
2. « Commencer » : une étape à la fois, une seule action principale. En haut, la frise des étapes ;
   puis le nom, la posture et le minuteur dans un anneau (pas d'anneau pour les répétitions), avec
   la série et le côté (G / D). L'écran reste allumé ; son et vibration marquent la fin d'un
   segment. Un avertissement de prudence (`caution`) reste toujours visible, et « Ensuite » aussi.
3. Sous l'action principale : « Passer » (raison en un tap) et, pendant le repos, « Passer le
   repos », et « Imprévu » (un tap : met en pause et ouvre le menu de séance — son, vibration,
   terminer). Le bouton « Consignes » déplie les consignes et les conseils de l'étape, à la place
   de l'image de posture. Au-delà de 3 sur 10 de douleur, on passe
   l'étape, pas la séance.
4. En fin de séance : douleur de 0 à 10, note facultative, enregistrement.

Une dose peut être ajustée étape par étape ; l'ajustement est noté au journal.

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

Son et vibration se règlent dans le même écran (« Réglages »), ainsi que l'apparence :

- **Thème** : « Calme » (par défaut) ou « Plein jour » ;
- **Affichage** : Système, Sombre ou Clair.

Le choix est gardé sur le téléphone et appliqué dès l'ouverture ; la couleur de la barre du
navigateur suit.
