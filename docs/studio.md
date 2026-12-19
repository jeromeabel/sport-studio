# Le studio (éditeurs)

Le studio sert à construire sur l'ordinateur : exercices (PNG + métadonnées), séances, programmes.

Lot 17b : une étape de séance peut être un test (champ `repere`, liste des tests du catalogue de
tests) ; le bilan est une séance faite de telles étapes. Le programme porte aussi `tests` (un test
prévu un jour, deux par semaine au plus). Les réponses du coach (`data/reponses/`) s'écrivent avec
le skill `coach`, pas dans le studio.
Il écrit les mêmes notes que celles décrites dans [donnees.md](donnees.md), sans YAML à la main.
Gestes du téléphone : [telephone.md](telephone.md).

## Lancer

```bash
pnpm dev     # appli + studio sur 127.0.0.1
```

Le studio n'existe qu'en dev : le build publié (GitHub Pages) ne contient ni ses écrans ni son
API. Il est à l'adresse `/studio`.

## Écrans

En-tête, de gauche à droite : **Exercices · Séances · Programme**, puis **Conseils ·
Propositions** (avec le nombre à trancher). À droite, « Ouvrir dans l'appli » ouvre la PWA de cet
ordinateur et rappelle l'état du bundle qu'elle a chargé.

Chaque écran a la même mise en page : le contenu à gauche, une colonne à droite (aperçu
téléphone, ou panneau d'un jour), et en bas une barre d'enregistrement qui dit ce qui a changé
(« Modifié · Marche sur place : durée 1 → 2 min ») avec « Annuler les modifications » et
« Enregistrer ». Sans changement, « Enregistrer » reste grisé.

### Accueil

- **À relire** : les propositions du coach encore ouvertes, et les exercices nouveaux qu'elles
  apportent (« Nouveau », « Sans image »). « Relire » ouvre chacune. Rien n'entre au téléphone
  avant votre relecture.
- **Cette semaine** : le programme en cours (semaine N sur M, objectif) et les 7 jours avec la
  **clé** de chacun (l'élément `main`, sinon le premier : même règle que le téléphone).
  Aujourd'hui s'ouvre d'office dans le panneau de droite ; cliquer un autre jour l'ouvre à sa
  place. Le panneau montre la séance principale et sa dose de la semaine, les optionnels et la
  note du jour ; « Changer la séance », « Ajouter un optionnel » et la note modifient le
  programme. Un jour modifié affiche « Jour modifié » avec « Annuler » et « Enregistrer ».
- **Téléphone** : « Préparer pour le téléphone » valide les notes et écrit le bundle, puis
  `pnpm send` (USB) ou `pnpm share` (wifi) l'envoient. En dev seulement, « Charger dans l'appli de
  cet ordinateur » importe ce bundle dans la PWA locale, pour vérifier avant l'envoi. Les erreurs
  des notes s'affichent ici.

### Exercices, Séances

Une liste à gauche (recherche, filtres), la fiche ou le détail au centre, l'aperçu téléphone à
droite. La fiche montre où l'exercice ou la séance sert (« Utilisé dans », « Utilisée dans ») ;
une séance montre aussi ses versions courtes. La liste des séances est une **bibliothèque** en
groupes : « Dans le programme », « Accès rapide », « Autres » ; les versions courtes sont rangées
sous leur séance.

### Éditeur de séance

Les phases dans l'ordre (échauffement, corps, retour au calme), une ligne par étape, et les
doses **dans la ligne** : séries, répétitions, tenue, repos, durée, côté. Le chevron d'une ligne
déplie le reste (texte affiché, jours, statut). « Ajouter un exercice » et « Ajouter une étape
texte » sous chaque phase.

Une phase peut tourner en boucle, dans la note de séance : `rounds: {count: 6, between: 15, rest: 60}`
= 6 tours, 15 s entre deux exercices, 60 s entre deux tours.

Deux listes de l'en-tête : **Type** (renfo, mobilité, souplesse, pause bureau, kiné ; donne l'icône
au téléphone) et **Version courte de** (la séance de base, proposée par « Plus court » au
téléphone). « — » laisse le champ absent. Une séance qui a déjà des versions courtes montre
« Base de : … » et ne peut pas devenir elle-même version courte. Sous « Plus » : slug, accès
rapide, et la case « Séance légère » (remplacement en cas d'imprévu, `light: true`, copié au
bundle).

Les `id` d'étape sont stables : ils ne changent pas quand on réordonne ou renomme.

**Ouvrir un exercice depuis son étape** (nom souligné) mène à sa fiche sans perdre la séance : les
saisies non enregistrées sont gardées. Sur la fiche, « Enregistrer l'exercice » écrit la note de
l'exercice tout de suite (la séance s'enregistre à part) ; « Revenir à la séance » retrouve la
séance telle que vous l'aviez laissée.

### Aperçu téléphone

La colonne de droite montre la séance ou l'exercice comme le téléphone, avec le thème du studio
et les doses de la semaine en cours. Deux largeurs (360, 412) ; pour une séance, deux vues :
**Liste** (la page de la séance) ou **Étape** (l'écran d'une étape, minuteur compris). L'aperçu
ne joue rien : ni minuteur, ni son, ni bouton actif. « Ouvrir dans l'appli » montre le vrai.

### Programme

« Programme » ouvre le programme en cours ; « Autres programmes » mène aux autres et à la
création. La grille vient en tête : semaines × jours, groupées par bloc, avec la séance de chaque
jour, « changé » quand un bloc modifie une dose, aujourd'hui surligné. Aujourd'hui s'ouvre d'office
dans le panneau de droite (s'il tombe dans le programme) ; cliquer une case ouvre ce jour. Sous la
grille, « Séries par geste » : les séries de renfo prévues dans la semaine, par geste et par jour,
pour le bloc du jour ouvert (sinon celui de la semaine en cours). Les gestes à zéro et les étapes
sans geste sont nommés ; l'échauffement, les étapes en pause et les activités ne comptent pas. C'est
un relevé, pas un objectif. Dessous, une silhouette face / dos montre les muscles de la semaine :
plein = principal, clair = en aide, pointillé = souplesse ou mobilité seulement. Puis les blocs : semaine type, changements, nombre de semaines.

### Conseils, Propositions

Liste à gauche, éditeur ou détail à droite ; voir les sections plus bas. Les propositions à
trancher viennent d'abord ; les traitées sont repliées sous « Traitées (n) ».

### Adresses

| Écran      | Création              |
| ---------- | --------------------- |
| Exercices  | `exercices/_nouveau`  |
| Séances    | `seances/_nouvelle`   |
| Programmes | `programmes/_nouveau` |
| Conseils   | `conseils/_nouveau`   |

Les chemins de création commencent par `_`, qui n'entre jamais dans un slug : un exercice de slug
`nouveau` s'ouvre normalement sur `exercices/nouveau`. L'écran « Exercices » s'appelait
« Catalogue » : un ancien lien `/studio/catalogue/…` mène au même exercice. Les notes, elles,
restent dans le dossier `catalogue/`.

## Règle d'écriture

Chaque enregistrement est contrôlé avant d'écrire.

- **Version d'abord.** Si la note a changé sur le disque depuis l'ouverture (Obsidian, Claude),
  le studio affiche le bandeau « modifiée ailleurs » : « Recharger » reprend la version du disque
  (vos changements sont perdus) ; « Garder ma version » conserve votre saisie, mais le prochain
  enregistrement sera refusé de nouveau tant que vous n'avez pas rechargé.
- **Pas de nouvelle erreur.** Un enregistrement qui ajouterait des erreurs est refusé, le
  formulaire reste tel quel. Exemple : retirer d'une séance (`renfo-demo`) une étape que le
  `change` d'un programme vise.
- **Commentaires YAML perdus.** Le frontmatter est réécrit en forme canonique, les commentaires
  `#` disparaissent. Le studio demande confirmation avant. Le corps de la note est conservé.
- **Forme canonique.** Une note enregistrée par le studio est réécrite entièrement : l'ordre des
  champs et la mise en forme peuvent changer par rapport à l'original.

## Notes invalides

Une note qui ne passe pas la validation s'ouvre en **lecture seule**, avec la liste des erreurs
et un lien pour l'ouvrir dans Obsidian. On la corrige là, puis on recharge.

## Publier un exercice

Un exercice créé est privé (`data/catalogue/`) par défaut. « Publier » le déplace vers
`catalogue/` (note + PNG), c'est-à-dire le dépôt **public**, poussé sur GitHub. Une confirmation
est demandée, et la publication est bloquée tant qu'il reste des changements non enregistrés.
Rien de personnel ne doit être dans la note publiée (voir « Règle de partage » dans
[donnees.md](donnees.md)). Équivalent en ligne de commande : `pnpm exo:publish <slug>`. Dépublier
n'existe pas.

## Ajouter ou reprendre un exercice

Le skill Claude Code `catalogue` prépare la fiche d'un exercice et nettoie son image. Il n'écrit
que dans `catalogue/` et `data/catalogue/`, propose avant d'écrire, et ne publie jamais.

- **Nouveau** (« ajoute un exercice … ») : le skill propose slug, nom, type, zones, geste (renfo),
  muscles, articulations, matériel,
  dose générique, consignes (voir « Consignes » dans `donnees.md`) et postures prévues. Il donne ensuite le prompt Gemini, une copie par
  posture. Vous générez l'image dans Gemini et donnez le chemin du PNG ; le skill lance
  `pnpm exo:image`, écrit la note (privée, dans `data/catalogue/`) après accord, puis
  `pnpm compile`.
- **Reprise** (« reprends `<slug>` ») : le skill lit la note, dit ce qui manque et propose un
  avant / après. Il ajoute ou corrige ; une consigne n'est jamais effacée ni réécrite sans votre
  accord sur cette consigne. L'image n'est refaite que si vous fournissez un nouveau PNG.

Le prompt Gemini vit dans le skill (`.claude/skills/catalogue/SKILL.md`). Il demande un **fond
blanc pur uni**, jamais « transparent » (Gemini dessinerait un faux damier), et aucun texte dans
l'image.

`pnpm exo:image <png> <slug> [--posture <n>] [--couleur]` rend le fond transparent, recadre la figure avec une
marge et ramène le grand côté à 768 px (jamais d'agrandissement). L'image va à côté de la note
(`catalogue/` ou `data/catalogue/`, par défaut ce dernier) : `<slug>.png`, ou `<slug>-<n>.png`
avec `--posture <n>` (n ≥ 2). Une image existante est remplacée (message « remplacée »). La
commande n'écrit que l'image, jamais la note.

Elle refuse, sans rien écrire (code de sortie 1) : fond pas uni, faux damier, couleurs (gris
uniquement), image vide après détourage, fichier introuvable ou qui n'est pas un PNG, slug
invalide, `--posture` invalide. Dans les quatre premiers cas, regénérer l'image avec le prompt du skill. Elle signale sans refuser un petit logo
retiré dans un coin, une petite source ou un fichier lourd.

`--couleur` sert aux anciennes images en couleur (celles migrées du vault) : pas de refus
« couleurs », et les grandes zones de fond enclavées (mur vu de face, vide entre bras et jambe)
deviennent aussi transparentes. Une image neuve reste en gris, avec le prompt du skill.

`pnpm postures:reprise` passe toutes les postures de `catalogue/` et `data/catalogue/` en mode
couleur : à sec par défaut (une ligne par image, poids avant → après), `--ecrire` pour réécrire en
place (une image illisible est signalée, les autres sont traitées). `--ecrire` refuse si `data/` n'est pas son propre dépôt git ou si `data/catalogue/` ou
`catalogue/` ont des modifications non commitées (le retour arrière passe par git). Repasser sur une image déjà détourée
ne la change qu'à peine (arrondi d'un pixel, tache de coin).

`pnpm postures:encre [<image.png> …]` passe les postures à l'encre : figure en niveaux d'encre,
flèches de mouvement en rouille. À sec par défaut ; `--ecrire` copie d'abord l'original en couleur
dans `data/archives/postures-couleur/`, puis réécrit l'image. Une image déjà à l'encre est laissée
telle quelle : relancer la commande après chaque image ajoutée. Elle liste les images à regarder
(rouge trop rare pour une flèche sûre, ou si étendu que c'est peut-être un vêtement). Pour revenir
en arrière : recopier l'original dans le dossier du catalogue.

Corriger une image : `--fleche x,y,l,h` (rectangle en pixels autour d'une flèche bleue, ou rouge quand
le rouge a débordé sur la figure) et `--efface x,y,l,h` (texte incrusté), répétables, une seule image
à la fois. L'image est refaite depuis son original en couleur, qui n'est pas modifié. Un rectangle
n'agit que sur les tracés entièrement contenus en lui : il peut mordre sur la figure sans l'abîmer.

## Supprimer

Un exercice ou une séance **utilisé** ne peut pas être supprimé : le studio affiche la liste de
ce qui l'utilise (par exemple `planche` dans `renfo-demo`, ou une séance dans un programme).
Retirer d'abord les usages.

## Reporter les niveaux

Quand un programme est fini, ses paliers peuvent devenir la nouvelle base des séances.

1. « Reporter les niveaux » n'est permis qu'une fois le programme **terminé** (aujourd'hui ≥
   début + nombre de semaines). Avant, le bouton est grisé, avec la raison. L'aperçu est
   calculé à l'ouverture ; il se referme si le programme est modifié entre-temps.
2. Une fenêtre montre l'aperçu avant → après et les programmes concernés, puis demande
   confirmation.
3. Dans l'éditeur, le bouton est grisé tant que le programme n'est pas enregistré.

« Nouveau à la suite » crée le programme suivant.

## Limite connue

Quand on modifie un exercice **existant**, un PNG ajouté est envoyé **tout de suite**. Si on
n'enregistre pas, il reste à côté de la note : dans `data/catalogue/`, ou dans `catalogue/` (public)
si l'exercice est publié. La garde anti-fuite (`pnpm leak-guard`, hook pre-commit) refuse de
commiter un PNG de `catalogue/` qu'aucune posture ne cite ; il faut alors le supprimer à la main.
En revanche, **à l'enregistrement**, le PNG d'une posture retirée est supprimé tout seul (sauf si
une autre note le cite). À la création d'un exercice, les PNG ne partent qu'à l'enregistrement, et
un PNG resté sur le disque sans note qui le cite est écrasé.

## Conseils

L'écran **Conseils** liste les conseils par ancre (exercices puis séances) : texte, source, date,
« inactif » le cas échéant, et une mise en garde quand un exercice dépasse 2 conseils actifs ou
une séance 3 (le téléphone n'en affiche pas plus). On y modifie une note directement, on en crée
une (« Nouveau conseil », ou « Ajouter » sous une ancre) et on la désactive en décochant
« Actif ». Un exercice ou une séance visé par un conseil ne peut pas être supprimé. Les
propositions du coach, elles, se décident dans l'écran Propositions.

## Propositions du coach

Le coach est un skill Claude Code (`coach`), pas une fonction de l'appli : il lit le journal, le
profil et le savoir, puis **propose**. Il n'écrit que dans `data/propositions/` ; vous décidez
dans le studio, écran **Propositions**.

- **Séance** : un brouillon, avec ses sources. « Ouvrir dans l'éditeur » l'ouvre dans l'éditeur
  de séance, aperçu compris, sans rien créer. Là, « Accepter » enregistre la séance, la range dans
  Séances et marque la proposition acceptée ; « Enregistrer » garde vos changements dans la note
  de la proposition, qui reste ouverte, à finir plus tard. Un exercice nouveau apporté par la
  proposition s'ouvre depuis son étape, comme ailleurs. « Refuser » ne crée rien.
- **Séance légère** : un brouillon `variantOf: <base>`, `light: true`, marqué « Variante légère
  de … ». `coach:check` refuse une variante plus dure que sa base (dose plus haute, repos plus
  court, pause ou prudence levée, ordre changé). Une fois compilée, l'imprévu du téléphone la propose.
- **Point** : une ligne par étape (monter, tenir, descendre, voir avec le soignant). Accepter,
  modifier ou refuser chaque ligne ; « Appliquer » coupe le bloc, le changement prend effet la
  semaine suivante ; « Clore » traite la proposition sans toucher au programme.
- **Programme** : un programme complet, ou la suite (blocs) d'un programme existant. Il s'ouvre
  dans l'éditeur de programme (`/studio/propositions/<note>/programme`) : grille semaines × jours,
  avec la répartition des objectifs et les sources. Un bandeau « Séances à relire d'abord » liste
  les propositions de séance citées ; « Accepter » reste bloqué tant que l'une d'elles n'est pas
  acceptée. « Accepter » écrit le programme (ou remplace les blocs pas encore commencés d'un
  programme existant : le passé et la semaine en cours restent) ; « Enregistrer » garde vos
  changements, « Refuser » ne crée rien.
- Étape `paused` / `caution` : seule action permise, voir avec le soignant, jamais de dose.
- Les éditeurs affichent des avertissements de règles (ordre de séance, tenue passive hors retour
  au calme, 48 h entre deux jours de jambes). Ils n'empêchent jamais d'enregistrer.

**Revue** (« revue de la semaine », « revue du mois ») : le coach lit `pnpm coach:revue
[semaine|mois] [AAAA-MM-JJ]` (jours tenus, séances, imprévus, douleurs, notes et
état des repères, en faits), répond en quelques lignes et ne propose au plus que trois suites (séance légère, point,
conseil), écrites seulement après accord. La revue ne s'écrit pas en proposition.

**Repères** : chaque proposition cite les tests utilisés et ce qu'ils décident (champ `decides` de la
note). Un test aide à choisir une variante ou un exercice ; seul, il ne monte jamais une dose.

**Programme** (« fais-moi un programme », « bloc suivant ») : le coach lit vos objectifs
(`data/profil/objectifs.md`, écrit avec vous), montre d'abord la semaine type dans la conversation,
puis écrit les propositions de séance et la proposition de programme après votre accord.

`pnpm coach:check [fichier]` valide les propositions (toutes sans argument) et les notes de
`data/savoir/` et `data/conseils/`. Le skill `import-vault` copie les notes sport utiles du vault `secondbrain`
(`vaultDir` dans `studio.config.json`) vers `data/profil/` et `data/savoir/`, après accord. Le skill `savoir` propose des sujets, puis, après accord, écrit des notes
sourcées dans `data/savoir/` à partir des seuls sites de la liste blanche
(`app/domain/savoir-sources.ts`), que `coach:check` vérifie.
