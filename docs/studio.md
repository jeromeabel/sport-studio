# Le studio (éditeurs)

Le studio sert à construire sur l'ordinateur : exercices (PNG + métadonnées), séances, programmes.
Il écrit les mêmes notes que celles décrites dans [donnees.md](donnees.md), sans YAML à la main.
Gestes du téléphone : [telephone.md](telephone.md).

## Lancer

```bash
pnpm dev     # appli + studio sur 127.0.0.1
```

Le studio n'existe qu'en dev : le build publié (GitHub Pages) ne contient ni ses écrans ni son
API. Il est à l'adresse `/studio`.

## Écrans

L'accueil du studio montre d'abord **cette semaine** : le programme en cours (semaine N/M, ou
« commence le … » / « terminé »), son objectif, les 7 jours avec la **clé** de chacun (l'élément
`main`, sinon le premier : même règle que le téléphone) et le nombre de propositions du coach à
trancher. Erreurs des notes et « Compiler » viennent ensuite.

| Écran      | Rôle                                                        | Création              |
| ---------- | ----------------------------------------------------------- | --------------------- |
| Exercices  | Liste des exercices, éditeur (PNG, postures, dose, repères) | `exercices/_nouveau`  |
| Séances    | Phases et étapes, doses, jours, ordre                       | `seances/_nouvelle`   |
| Programmes | Semaine type par bloc, changements, grille semaines × jours | `programmes/_nouveau` |
| Conseils   | Conseils par ancre (exercice ou séance), éditeur            | `conseils/_nouveau`   |
| Compiler   | Sur l'accueil du studio : valide les notes, écrit le bundle | -                     |

Les chemins de création commencent par `_`, qui n'entre jamais dans un slug : un exercice de slug
`nouveau` s'ouvre normalement sur `exercices/nouveau`. L'écran « Exercices » s'appelait
« Catalogue » : un ancien lien `/studio/catalogue/…` mène au même exercice. Les notes, elles,
restent dans le dossier `catalogue/`.

Dans l'éditeur de séance, la case « Séance légère (remplacement en cas d'imprévu) » marque une
séance courte que le téléphone propose à la place d'une séance prévue (`light: true`, copié au
bundle). La liste des séances est une **bibliothèque** en trois groupes : légères (proposées par
l'imprévu), dans un programme, hors programme. « Accès rapide » reste à part.

Deux listes de l'en-tête : **Type** (renfo, mobilité, souplesse, pause bureau, kiné ; donne l'icône
au téléphone) et **Version courte de** (la séance de base, proposée par « Plus court » au
téléphone). « — » laisse le champ absent. Une séance qui a déjà des versions courtes montre
« Base de : … » et ne peut pas devenir elle-même version courte.

Les `id` d'étape sont stables : ils ne changent pas quand on réordonne ou renomme.

La grille d'un programme est compacte : séances du jour, « clé », « changé » ; la semaine en cours
est surlignée. « Afficher les doses » déplie les étapes, comme le téléphone : filtrées par jour,
sans les étapes `paused`.

Les propositions à trancher viennent d'abord ; les traitées sont repliées sous « Traitées (n) ».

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

- **Nouveau** (« ajoute un exercice … ») : le skill propose slug, nom, type, zones, matériel,
  dose générique, consignes et postures prévues. Il donne ensuite le prompt Gemini, une copie par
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

- **Séance** : un brouillon, avec ses sources. « Ouvrir dans l'éditeur » crée la séance puis
  l'ouvre ; « Refuser » ne crée rien.
- **Séance légère** : un brouillon `variantOf: <base>`, `light: true`, marqué « Variante légère
  de … ». `coach:check` refuse une variante plus dure que sa base (dose plus haute, repos plus
  court, pause ou prudence levée, ordre changé). Une fois compilée, l'imprévu du téléphone la propose.
- **Point** : une ligne par étape (monter, tenir, descendre, voir avec le soignant). Accepter,
  modifier ou refuser chaque ligne ; « Appliquer » coupe le bloc, le changement prend effet la
  semaine suivante ; « Clore » traite la proposition sans toucher au programme.
- Étape `paused` / `caution` : seule action permise, voir avec le soignant, jamais de dose.
- Les éditeurs affichent des avertissements de règles (ordre de séance, tenue passive hors retour
  au calme, 48 h entre deux jours de jambes). Ils n'empêchent jamais d'enregistrer.

**Revue** (« revue de la semaine », « revue du mois ») : le coach lit `pnpm coach:revue
[semaine|mois] [AAAA-MM-JJ]` (jours tenus, séances, imprévus, douleurs, notes, en
faits), répond en quelques lignes et ne propose au plus que trois suites (séance légère, point,
conseil), écrites seulement après accord. La revue ne s'écrit pas en proposition.

`pnpm coach:check [fichier]` valide les propositions (toutes sans argument) et les notes de
`data/savoir/` et `data/conseils/`. Le skill `import-vault` copie les notes sport utiles du vault `secondbrain`
(`vaultDir` dans `studio.config.json`) vers `data/profil/` et `data/savoir/`, après accord. Le skill `savoir` propose des sujets, puis, après accord, écrit des notes
sourcées dans `data/savoir/` à partir des seuls sites de la liste blanche
(`app/domain/savoir-sources.ts`), que `coach:check` vérifie.
