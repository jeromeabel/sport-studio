# Formats de données

Toutes les données sont des notes Markdown (frontmatter YAML + corps), lisibles dans Obsidian.
L'appli les valide avec les schémas de `app/domain/schema.ts` : une valeur invalide donne le
message `<chemin> : <problème>` et rien n'est écrit.

Clés inconnues : **refusées** dans les notes d'exercice, les doses, les étapes, les phases, les
jours, les blocs et les `changes`. **Ignorées sans erreur** au premier niveau d'une note de séance
ou de programme (et dans `rules[]`) : une faute de frappe sur une clé facultative (`quik`, `gaol`…)
passe donc inaperçue, à relire. Les noms de fichiers des notes sont en `a-z`, `0-9`, `-`.

## Règle de partage

Ce dépôt est public. La note d'un exercice décrit l'exercice pour n'importe qui. Tout ce qui parle
de l'utilisateur (dosage personnel, palier, statuts, avis, douleur, séances, programmes, journal)
vit dans `data/`, qui est gitignoré, dépôt git local sans remote.

- `catalogue/` : exercices génériques, publics.
- `data/catalogue/` : exercices `private: true` (note et PNG).
- `data/seances/`, `data/programmes/` : séances et programmes.
- `data/modeles/` : modèles de séance, points de départ d'une nouvelle séance au studio. Même format
  qu'une séance ; jamais dans le bundle.

## Exercice (`<slug>.md` + `<slug>.png`)

Frontmatter (clés strictes) : `name`, `type` (`renfo` | `mobilite` | `souplesse` | `cardio` | `equilibre`), `zones[]`, `movement`, `muscles` et `joints` (facultatifs, voir plus bas), `equipment[]` (facultatif, défaut vide), `needs[]` (facultatif, voir « Matériel et lieu »), `place` (facultatif), `dose` (facultative), `doseNote` (facultative), `gaps[]` (facultatif : écarts de forme courants, en deux ou trois mots, six au plus ; proposés en un tap dans la note d'exercice du téléphone), `side` (facultatif, `{word?, shown?}` : `word`, la partie du corps nommée avec le côté ; `shown`, le côté que montre l'image, pour la retourner au lecteur), `postures[]` (`{image, label}`,
vide ou absent tant que l'image est à faire : l'exercice s'affiche alors sans posture), `private`. Le corps commence par la liste des consignes, puis des notes.

**Consignes.** Une ligne par mot, dans cet ordre, seulement les mots utiles : Départ, Pieds, Jambes, Hanches, Dos, Bras, Regard, Geste, Souffle. Forme : `- Dos : plat, immobile` ; l'appli met le mot en gras. Une consigne sans ces mots reste valide et s'affiche telle quelle.

**Références.** `refs[]` (facultatif, 3 au plus, sans doublon), sur un exercice ou une séance
(`app/domain/refs.ts`) :

```yaml
refs:
  - { titre: Planche expliquée, url: https://example.org/planche }
  - { titre: Planche sur les genoux, vers: "exercice:planche-genoux" }
```

`titre` (80 caractères au plus) et soit `url` (http ou https), soit `vers` : `exercice:<slug>`,
`seance:<slug>`, `source:<id>`, `savoir:sport/<note>`, `savoir:medical/<note>` ou `savoir:nutrition/<note>`. Une note publique
n'accepte que des liens web, et seuls ceux-là entrent au bundle. Une cible interne disparue se
signale sans bloquer.

**Geste, muscles, articulations.** Trois champs facultatifs, en listes fermées (`app/domain/schema.ts`,
libellés dans `app/domain/body.ts`). C'est une lecture du geste, pas une mesure.

```yaml
movement: tirer
muscles: { principal: [haut-du-dos], aide: [bras, epaules] }
joints: [epaules, coudes, poignets]
```

- `movement` (« geste » à l'écran), **renfo seulement** : `pousser`, `tirer`, `cuisses`,
  `arriere-hanches`, `tronc-face`, `tronc-cote`, `tronc-rotation`, `mollets`,
  `cotes-hanches` (écarter ou serrer la jambe), `rotation-epaule`.
- `muscles.principal` (1 à 3) et `muscles.aide` (0 à 4), sans doublon entre les deux : `poitrine`,
  `haut-du-dos`, `epaules`, `bras`, `ventre`, `flancs`, `bas-du-dos`, `fessiers`, `avant-cuisses`,
  `ischios`, `adducteurs`, `flechisseurs-hanche`, `mollets`, `nuque`. Souplesse : le muscle étiré.
- `joints`, celles qui bougent ou portent nettement : `nuque`, `epaules`, `coudes`, `poignets`,
  `colonne`, `hanches`, `genoux`, `chevilles`.

`zones` reste libre : recherche, et règle des 48 h sur les jambes.

**Type et famille.** Le type dit la nature de l'exercice ; il range l'exercice dans une des quatre
familles d'activité des repères de santé publique (OMS, Santé publique France, NHS). La famille se
déduit du type, elle ne s'écrit pas dans la note. Un contexte (pause au bureau) ou une provenance
(exercice montré par un kiné) n'est pas un type.

| `type`      | Famille       |
| ----------- | ------------- |
| `cardio`    | endurance     |
| `renfo`     | renforcement  |
| `mobilite`  | souplesse (active, en mouvement) |
| `souplesse` | souplesse (passive, tenue)       |
| `equilibre` | équilibre     |

**Matériel et lieu.** `equipment[]` liste le matériel à prévoir, sans doublon ; `place` indique où
faire l'exercice (absent = partout). Le matériel décrit l'exercice pour n'importe qui ; ce que
l'utilisateur possède n'y figure pas.

| Clé `equipment`  | Libellé                 |
| ---------------- | ----------------------- |
| `elastique`      | élastique               |
| `matelas`        | matelas                 |
| `chaise`         | chaise                  |
| `mur`            | mur                     |
| `marche`         | marche d'escalier       |
| `corde-a-sauter` | corde à sauter          |
| `chaussures`     | chaussures de jogging   |

`needs[]` liste ce que l'exercice exige du lieu et qu'on n'emporte pas : `porte` (porte ou cadre de
porte), `barre` (barre de traction), `montant` (montant ou poteau). Il reste dans la note, jamais
dans le bundle. Un exercice qui en a besoin et ne le déclare pas échappe au contrôle ci-dessous.

**Ce que l'utilisateur a** : `data/profil/materiel.md`, frontmatter `interieur[]`, `exterieur[]`
(clés de `equipment` et de `needs`) et `dehors[]` (slugs des séances faites dehors, qui ont droit aux
deux listes). Une étape de séance dont le matériel manque est une erreur de `pnpm coach:check` (séances
et propositions ouvertes) et un avertissement de `pnpm compile` ; une étape en pause est ignorée, un
test est jugé sur l'exercice de ses images. Fichier absent : aucun contrôle.

| Clé `place` | Libellé       |
| ----------- | ------------- |
| `interieur` | en intérieur  |
| `exterieur` | en extérieur  |

Une activité de jour (marche, footing) demande ses chaussures sans rien saisir.

Une image s'appelle `<slug>.png` ou `<slug>-<n>.png` et se trouve dans le même dossier que la note ;
une image n'appartient qu'à un exercice. `private: true` seulement sous `data/catalogue/`,
`private: false` seulement sous `catalogue/` (sinon : `pnpm exo:publish <slug>`). Un même slug ne
peut pas exister dans les deux dossiers.

```markdown
---
name: Pompe sur genoux
type: renfo
zones: [pectoraux, bras]
dose: { sets: 3, reps: [8, 12], rest: 60 }
postures:
  - { image: pompe-genoux.png, label: Position basse }
private: false
---

- Dos gainé, de la tête aux genoux.
- Coudes à 45 degrés du tronc.
```

## Dose

Objet strict, tous champs facultatifs : `sets`, `reps`, `hold`, `duration` (entier positif ou
intervalle `[a, b]` avec a < b), `rest` (entier positif seulement, pas d'intervalle, secondes),
`side` (booléen). `hold`, `rest` et `duration` sont en secondes. La dose ne sert qu'au minuteur ;
le texte affiché est `detail`.

**Quelle dose pilote le minuteur** : seule la dose de l'**étape**, résolue par semaine (base de la
séance + `changes` des blocs), pilote le minuteur. La `dose` d'un exercice est un défaut que le
studio recopie dans une nouvelle étape, jamais un repli à l'exécution. Une étape sans dose n'a pas
d'entrée dans le bundle (`programme.schedule[].doses`) : l'appli affiche « Fait ».

## Séance (`data/seances/<slug>.md`)

Frontmatter : `title`, `quick` (facultatif), `daily` (facultatif : rangée sous la carte du jour, montrée chaque jour ; exclusive avec `quick`), `light` (facultatif : séance légère, proposée en
remplacement en cas d'imprévu), `type?` (`renfo` | `mobilite` | `souplesse` | `bureau` | `cardio` | `equilibre`),
`variantOf?` (slug de la séance de base dont celle-ci est la variante légère ; vérifié à la
compilation : la base existe, n'est pas la séance elle-même, ni elle-même une variante), `phases[]` avec `title`, `subtitle?` et `steps[]`. `refs[]` comme
pour un exercice. Au studio, le menu de la séance règle « Type » et « Version légère de… » (une séance
qui sert déjà de base ne peut pas devenir version légère).
Une étape : `id` stable (a-z, 0-9, `-`, 3 caractères minimum, unique dans la séance), `slug`
(exercice du catalogue, facultatif), `label`, `detail?`, `dose?`, `days?` (`lun` à `dim`),
`status?` (`paused` | `caution`).

**Sur la page Plan (lot 25a).** `plan?` dit comment la séance se montre dans la grille du studio ; tout
est facultatif, et rien n'entre dans le bundle : `court` (nom, 24 signes au plus), `but` (à quoi elle
sert, 60 signes au plus), `cle` (un ou deux `id` d'étape dont la dose se lit dans la case), `mot` (ce
que compte cette dose, 20 signes au plus), `image` (exercice qui illustre le jour).

```yaml
plan: { court: Haut du corps, but: Pousser et tirer, cle: [pompes], mot: pompes, image: pompe-genoux }
```

**Bilan (lot 17b).** Une étape peut porter `repere: <slug>` à la place de `slug` (les deux ensemble sont
refusés) : c'est un test, un écran du lecteur ; une séance dont les étapes de test dominent est un
bilan. Le slug doit nommer un test de `data/reperes/`.

**Départ (lot 18).** `depart: true` : la séance d'échauffement du bilan de départ (une seule ;
ni `quick`, ni `daily`, ni étape `repere:`, jamais citée par un programme). Le téléphone la lance
avant les essais du départ.

```markdown
---
title: Exemple
phases:
  - title: Échauffement
    steps:
      - { id: cercles-epaules, label: Cercles d'épaules, dose: { reps: 10, side: true } }
  - title: Corps
    steps:
      - { id: pompes, slug: pompe-genoux, label: Pompes, dose: { sets: 3, reps: 10, rest: 60 } }
---
```

## Programme (`data/programmes/<slug>.md`)

Frontmatter : `name`, `start` (un lundi, `AAAA-MM-JJ`), `weeks` (égal à la somme des `weeks` des
blocs), `goal`, `rules[]` (facultatif, `{title, items[]}`), `blocks[]` (au moins un ; `changes`
facultatif partout, premier bloc compris). Un bloc : `weeks` (répétitions de la semaine type), `days`
(`lun` à `dim`, chacun `{note?, items[]}`) et `changes[]`. Un élément de jour est soit
`{seance, main?}`, soit `{activity, label, main?}` (`karate` | `velo` | `marche` | `footing`) ; au
plus un `main` par jour. Un changement `{seance, step, dose}` remplace la dose entière de l'étape
visée (par `id`). Les blocs sont des surcouches cumulatives sur la note de séance.
`tests?` (lot 17b) : `[{ week, day, repere }]`, un test prévu un jour de la semaine `week` (au plus 2 par
semaine, 1 par jour, test existant et non en pause).

Ajouts du lot 25a, tous facultatifs :

- activité : `minutes: [35, 40]`, durée visée du moins au plus (dans le bundle) ;
- bloc : `rounds[]`, le nombre de tours d'une phase à tours, désignée par une de ses étapes (dans le
  bundle, déjà résolu par semaine) ;
- programme : `objectifs[]` `{id, cibles[]}`, un objectif du profil et les séances ou activités qui y
  mènent ; `voulu[]`, les points « À regarder » que l'utilisateur a dits voulus. **Jamais dans le
  bundle.**

Une appli d'avant le lot 25a refuse un bundle qui porte `minutes` : publier l'appli, l'ouvrir une
fois sur le téléphone, puis envoyer le bundle.

```markdown
---
name: Exemple
start: 2026-01-05
weeks: 4
goal: Régularité
blocks:
  - weeks: 2
    days:
      lun: { items: [{ seance: exemple, main: true }] }
      mer: { items: [{ activity: marche, label: Marche }] }
  - weeks: 2
    days:
      lun: { items: [{ seance: exemple, main: true }] }
    changes:
      - { seance: exemple, step: pompes, dose: { sets: 3, reps: 12, rest: 60 } }
---
```

## Bundle (`data/build/bundle.zip`)

`pnpm compile` valide toutes les notes, puis écrit un zip (format `2` ; un bundle format `1` reste lisible, sans conseil ; un `exos.json` sans `equipment` reste valide, défaut vide) :

| Fichier          | Contenu                                                                    |
| ---------------- | -------------------------------------------------------------------------- |
| `manifest.json`  | `{format, compiledAt}`                                                     |
| `exos.json`      | exercices : `slug`, `name`, `type`, `zones`, `movement?`, `muscles?`, `joints?`, `equipment`, `place?`, `dose?`, `doseNote?`, `gaps?`, `side?`, `cues`, `postures`, `refs?` (liens web seulement) |
| `seances.json`   | séances : `slug`, `title`, `quick?`, `daily?`, `light?`, `type?`, `variantOf?`, `minutes` (durée estimée, entier ≥ 1 ; facultatif dans un bundle plus ancien), `phases`, `refs?` (liens web seulement) |
| `programme.json` | programme actif résolu (`schedule[]` : `week`, `block`, `days`, `doses`, `changed`), ou `null` |
| `conseils.json`  | conseils actifs : `id` (nom de la note), `source`, `date`, `anchor`, `text` (ni `ref`, ni corps, ni notes inactives) |
| `reperes.json`   | repères : `slug` et les champs de la note (absent d'un bundle plus ancien : aucun) |
| `reponses.json`  | réponses du coach : `date`, `entry`, `step?`, `note`, `text` (absent d'un bundle plus ancien ou sans réponse) |
| `parcours.json`  | parcours de footing : `defaut?`, `fond?`, `parcours[]` (absent d'un bundle plus ancien ou sans note) |
| `parcours/`      | les images de carte citées par les parcours                                |
| `postures/`      | les PNG des exercices                                                      |

`doses` donne, pour chaque semaine, la dose résolue par séance puis par `id` d'étape ; `changed`
liste les étapes dont la dose diffère de la semaine précédente.

**Programme actif** (date du jour de l'ordinateur) : le programme en cours (le plus récent s'il y
en a plusieurs), sinon le plus proche à venir, sinon le dernier commencé. Tous les programmes sont
quand même résolus : une erreur dans n'importe lequel bloque la compilation.

La compilation est refusée, sans rien écrire, si une note est invalide, si une étape vise un
exercice inconnu, si un jour vise une séance inconnue, si un `change` vise une étape inconnue
(`seance` + `id`), ou si une règle d'image ci-dessus n'est pas tenue.

## Règles du plan (`data/profil/regles.md`)

Facultatif. Lues par la page Plan du studio pour prévenir, jamais pour bloquer ; jamais dans le
bundle. Frontmatter : `regles[]`, chacune `{id, genre, cible, valeur?, pourquoi, origine}`.

| `genre`        | Prévient quand…                                   | `valeur`    |
| -------------- | ------------------------------------------------- | ----------- |
| `pas-de-suite` | la cible revient deux jours de suite              | interdite   |
| `max-semaine`  | la cible revient plus de `valeur` fois            | obligatoire |
| `max-minutes`  | une activité dure plus de `valeur` minutes        | obligatoire |
| `attente`      | la cible est prévue alors qu'elle attend un avis  | interdite   |

`cible` : une activité, une séance, un geste ou un exercice qui existe. `origine` : `soignant`,
`moi` ou `usage`, affichée avec le point. `pourquoi` s'affiche tel quel.

```yaml
---
regles:
  - { id: marche-espacee, genre: pas-de-suite, cible: marche, pourquoi: Un jour de repos entre deux., origine: moi }
---
```

## Conseil (`data/conseils/<slug>.md`)

Une note par conseil, affiché à son ancre seulement, sur une ligne. Frontmatter :

| Champ    | Rôle                                                                      |
| -------- | ------------------------------------------------------------------------- |
| `text`   | une ligne, 120 caractères au plus                                         |
| `source` | `moi`, `soignant` ou `coach`                                              |
| `anchor` | exactement une clé : `{ exercice: <slug> }` ou `{ seance: <slug> }`       |
| `date`   | `AAAA-MM-JJ`                                                              |
| `ref`    | facultatif, d'où vient le conseil (jamais compilé)                        |
| `active` | `true` par défaut ; `false` : la note reste mais n'entre pas dans le bundle |

Le corps de la note est libre et ne sort pas du studio. Exemple :

```yaml
---
text: Garder les épaules loin des oreilles.
source: moi
anchor: { exercice: planche }
date: 2026-11-20
---
```

### Proposition de conseils (`data/propositions/`, `kind: conseil`)

Le coach écrit ses conseils en proposition ; rien n'entre dans `data/conseils/` avant « Appliquer »
dans le studio (vue « Idées du coach » ; la vue Conseils sert à éditer les notes directement). Frontmatter : `kind`, `date`, `status`, `summary`, `items[]`. Un item :

| Champ    | Rôle                                                                              |
| -------- | --------------------------------------------------------------------------------- |
| `id`     | unique dans la proposition                                                        |
| `action` | `add` (défaut) ou `deactivate`                                                    |
| `anchor` | `add` seulement : `{ exercice: <slug> }` ou `{ seance: <slug> }`                  |
| `text`   | `add` seulement : une ligne, 120 caractères au plus                               |
| `target` | `deactivate` seulement : slug d'un conseil du coach                               |
| `why`    | une phrase                                                                        |
| `refs`   | sources citées ; `refs[0]` devient le `ref` du conseil                            |

`add` s'accepte, se modifie (texte final) ou se refuse ; `deactivate` s'accepte ou se refuse.
« Appliquer » écrit une note `<ancre>-<n>` (`source: coach`, date du jour, `ref` = `refs[0]`, corps =
`why`), ou passe la note visée à `active: false`. Un item vers un exercice `paused` / `caution`, une
ancre ou une cible introuvable, un conseil qui n'est pas du coach ou déjà inactif est bloqué. Exemple :

```yaml
---
kind: conseil
date: 2026-12-07
status: open
summary: Deux conseils sur le pont fessier
items:
  - id: c1
    action: add
    anchor: { exercice: pont-fessier }
    text: Pousser dans les talons, bassin stable.
    why: Même consigne revenue dans trois séances notées.
    refs: [savoir/placement-bassin]
  - id: c2
    action: deactivate
    target: pont-fessier-1
    why: Plus utile, étape propre depuis plusieurs séances.
---
```

Au téléphone : au plus 2 conseils par exercice et 3 par séance ; réglables par source dans
Données.

## Repère (`data/reperes/<slug>.md`)

Un petit test choisi par l'utilisateur, avec son chemin de paliers. Frontmatter :

| Champ | Rôle |
| --- | --- |
| `label` | nom affiché |
| `court` | nom de 24 signes au plus pour la page Plan du studio (facultatif, hors du bundle) |
| `how` | consignes, une ligne chacune (facultatif) |
| `kind` | `nombre` (fois), `temps` (secondes), `distance` (km), `poids` (kg), `longueur` (cm, une mesure au mètre ruban, sans paliers), `palier` (marches en texte) |
| `paliers` | nombres croissants, ou textes pour `palier` ; pour `poids`, les kilos en moins depuis le premier relevé (jamais un poids visé) ; aucun pour `longueur` |
| `lignes` | trois au plus, `{valeur, libelle}` : lignes en pointillé sur la courbe, jamais un but ni un jugement (facultatif ; pas pour `palier`) |
| `every` | toutes les n semaines (1 par défaut) |
| `order` | ordre de passage (100 par défaut) |
| `status`, `statusNote` | `paused` et sa raison : montré, jamais proposé |
| `decides` | ce que le résultat change, en une phrase (facultatif) ; montrée au téléphone le jour du relevé |
| `movements` | gestes de renfo mesurés (facultatif), mêmes valeurs que `movement` du catalogue |
| `objectifs` | `id` d'objectifs du profil servis (facultatif) ; vérifiés par `coach:check`, jamais dans le bundle |
| `part` | rangement des tests : `force`, `geste`, `souplesse` ou `mesure` (facultatif ; absent : `mesure`) |
| `images` | une par palier, même nombre que `paliers` (facultatif) : nom d'un PNG du catalogue (public ou privé), ou `null` pour un palier sans image ; une image introuvable ou un nombre faux arrête la compilation, et un exercice dont une image sert un test ne peut pas être supprimé |
| `question` | titre de l'écran du bilan (facultatif ; absent : `label`) |
| `depart` | `true` : fait partie du bilan de départ (exige `images`) ; force et gestes sont déclarés, les autres essayés après l'échauffement |
| `amount` | pour `palier` : `fois` ou `secondes`, la quantité demandée avec la version (facultatif) |
| `debut` | pour `palier` : version proposée d'abord au départ (rang à partir de 1, facultatif) |

## Parcours de footing (`data/parcours/footing.md`)

Une seule note pour tous les parcours, écrite par la page Footing du studio. Un tracé dit où l'on habite :
la note et ses images restent dans `data/` et n'en sortent que par le bundle, vers le téléphone. Frontmatter :

| Champ | Rôle |
| --- | --- |
| `defaut` | `id` du parcours déjà choisi à l'ouverture de la feuille (facultatif) |
| `fond` | `true` : la carte se montre derrière le tracé (facultatif) |
| `parcours[]` | `id`, `nom`, `km` (100 au plus), `passages[]` (lieux traversés, dans l'ordre) |
| `parcours[].trace` | points `[x, y]`, y vers le bas (facultatif) |
| `parcours[].lieux` | noms posés sur le tracé : `{nom, point}`, `point` = rang dans `trace` (facultatif) |
| `parcours[].carte` | `{image, largeur, hauteur}`, image rangée à côté de la note ; exige un `trace` (facultatif) |

Jamais de carte en ligne.

## Réponse du coach (`data/reponses/<date>-<slug>.md`)

Réponse à une note du journal (lot 17b), écrite par le skill `coach` après accord. Une réponse par
note ; refaire remplace.

```yaml
---
date: 2026-12-02
entry: <id de l'entrée du journal>
step: <id d'étape, pour une note d'exercice>   # facultatif
note: <texte exact de la note à laquelle on répond>
---
Texte de la réponse, 400 caractères au plus.
```

La clé d'une réponse est `entry` (plus `step`) : deux réponses pour la même clé sont refusées. Si la
note change ensuite (aux espaces près), elle redevient « sans réponse » pour le coach ; la réponse
reste visible. `pnpm coach:check` vérifie que l'entrée existe au journal (non effacée), que l'étape
y existe, que la note n'est pas vide et la longueur ; une réponse orpheline n'empêche pas la
compilation, le téléphone ne la montre pas. `pnpm coach:revue` liste les notes sans réponse.

## Objectifs (`data/profil/objectifs.md`)

Ce que l'utilisateur veut travailler, dans ses mots ; lu par le coach, validé par `pnpm coach:check`,
jamais compilé dans le bundle. Frontmatter : `objectifs[]` (au moins un), chacun `{id, texte, court?,
rang, indicateur?}` : `id` unique (slug), `court` nom de 24 signes au plus montré sur la page Plan
(à défaut `texte`), `rang` `prioritaire` ou `general`.

```yaml
---
objectifs:
  - { id: souplesse-hanches, texte: Retrouver de l'amplitude aux hanches, rang: prioritaire, indicateur: S'accroupir sans compensation }
  - { id: entretien-cardio, texte: Garder un peu de cardio, rang: general }
---
```

### Proposition de programme (`data/propositions/`, `kind: programme`)

Frontmatter : `kind`, `date`, `status`, `summary`, `programme` (slug écrit, ou programme visé),
`complet` (un programme entier, `start` = lundi à venir) **ou** `suite: {blocks}` (jamais les deux),
`seances[]` (identifiants des notes de proposition de séance citées, par exemple
`2026-12-07-mobilite-a`), `repartition[]` (`{objectif, ou[]}` : `ou` = activités ou slugs de séance
de la semaine type), `sources[]` (`{text, ref?}`). `coach:check` exige que chaque objectif figure
dans la répartition et que chaque bloc le travaille, que les séances et étapes visées existent,
qu'un programme complet n'existe pas déjà. Dans le studio, une répartition incomplète ne bloque pas
« Je prends ». Prendre l'idée : un `complet` écrit
`data/programmes/<slug>.md` ; une `suite` remplace les blocs pas encore commencés (passé et semaine
en cours gardés, `weeks` recalculé ; sur un programme pas commencé, le premier bloc proposé n'a pas
de `changes`). Les séances citées s'acceptent d'abord.

```yaml
---
kind: programme
date: 2026-12-07
status: open
summary: Bloc suivant de « base », deux semaines
programme: base
seances: [2026-12-07-mobilite-a]
repartition:
  - { objectif: souplesse-hanches, ou: [mobilite-a] }
  - { objectif: entretien-cardio, ou: [marche] }
suite:
  blocks:
    - weeks: 2
      days:
        lun: { items: [{ seance: renfo-base, main: true }] }
        ven: { items: [{ seance: mobilite-a, main: true }] }
        mer: { items: [{ activity: marche, label: Marche }] }
sources:
  - { text: "Pont fessier propre deux séances de suite" }
---
```

## Savoir (`data/savoir/{sport,medical,nutrition}/<slug>.md`)

Une note par sujet, lue par le coach, jamais compilée dans le bundle. Frontmatter :

| Champ       | Rôle                                                                        |
| ----------- | --------------------------------------------------------------------------- |
| `origine`   | `soignant`, `vault` ou `web` (rang décroissant : le soignant l'emporte)     |
| `source`    | obligatoire : URL principale (`web`), lien de note du vault, avis cité      |
| `date`      | `AAAA-MM-JJ`                                                                |
| `confiance` | `haute`, `moyenne` ou `basse`                                               |
| `concerne`  | étiquettes libres (slugs d'exercices, notions), non contrôlées              |

Une note `origine: web` (écrite par le skill `savoir`) porte des règles courtes avec renvois `[n]`
et une section finale `## Sources` numérotée (titre, organisme, URL, date de consultation).
`pnpm coach:check` refuse alors : une `source` hors liste blanche (`app/domain/savoir-sources.ts`,
https seulement), une section `## Sources` absente, sans URL ou avec une URL hors liste, une
`source` absente de `## Sources`, une URL hors liste ailleurs dans le corps, une entrée `n.` sans URL, un renvoi `[n]` sans entrée `n.`. Les notes `vault` et
`soignant` ne sont contrôlées que sur leur format. Exemple (inventé) :

```markdown
---
origine: web
source: https://www.has-sante.fr/exemple
date: 2026-12-07
confiance: haute
concerne: [planche, gainage]
---
- Règle courte et actionnable. [1]

## Sources

1. Titre — HAS — https://www.has-sante.fr/exemple — consulté le 2026-12-07
```

## Journal (téléphone)

Le journal vit dans le téléphone (IndexedDB) ; il n'en sort que par l'export, à la demande.
Bouton « Exporter » (Paramètres, ligne Journal) : écrit `journal-AAAA-MM-JJ.json` dans le dossier
du téléphone s'il est choisi ; sinon `journal-AAAA-MM-JJ-HHMMSS.json`, partagé (*Partager*)
si le navigateur le permet, sinon téléchargé.

```json
{ "format": 2, "exportedAt": "…", "entries": [ … ] }
```

Le format 2 est un sur-ensemble du format 1 : un export format 1 reste lisible tel quel.

`entries` est trié par date puis heure de début. Quatre sortes d'entrées, distinguées par `kind` :

- `seance` : `id`, `date`, `startedAt`, `seance` (slug), `programme?`, `week?`, `durationSec`,
  `pain?` (0–10, douleur de séance, facultative), `note`, `steps[]`, `replaces?` (slug de la séance
  prévue, quand celle-ci est une séance légère faite à sa place), `status?` (absent = menée au
  bout ; `stopped` = arrêtée, avec `plannedSteps` = nombre d'étapes prévues ; `declared` = faite
  sans détail, ni étapes ni durée), `plannedSteps?`, `updatedAt?` (date-heure de la dernière
  modification) ;
- `activity` : `id`, `date`, `activity?` (`karate` | `velo` | `marche` | `footing` ; absent =
  activité libre), `label` (non vide), `durationMin?`, `distanceKm?` et `parcours?` (`id` du
  parcours ; absent = autre distance ; la distance notée ne change pas si le parcours change ensuite), `note?`,
  `replaces?` (slug de la séance prévue qu'elle remplace), `updatedAt?` ;
- `imprevu` : un imprévu sur la séance prévue d'un jour. `id` (`imprevu-<date>-<séance>` : un seul
  par séance et par jour, refaire un choix l'écrase), `date` (jour prévu), `seance` (slug),
  `programme?`, `week?`, `reason?` (`time` | `fatigue` | `health` | `other` ; `health` obligatoire
  pour `rest`), `choice` (`moved` |
  `replaced` | `rest` | `dropped`), `to?` (date cible, si `moved`), `replacement?` (séance légère,
  si `replaced`), `progress?` (`{ done, of }`, si le choix vient en cours de séance), `pain?`
  (douleur la plus forte d'une étape passée pour douleur), `note?`, `updatedAt?`.
- `releve` : le relevé d'un repère : `id` (`releve-<date>-<slug>` : un par test et par jour), `date`, `repere` (slug), `label`, `value` (pour `palier`,
  le rang de la marche, 0 = aucune), `text` (la valeur en clair), `unit?` (`kind` du test à la saisie : sert à
  reconnaître une ancienne mesure), `note?`, `updatedAt?`, `removed?` (effacé : même entrée, `removed: true` et
  un `updatedAt` neuf, que la fusion propage ; toute lecture l'ignore), `amount?` (combien, avec une version), `mode?` (`declare` : dit sans essayer,
  jamais un palier atteint ; `inconnu` : « Je ne sais pas » ; `passe` : passé pendant l'essai), `time?` (`HH:MM`) et `fasting?` (`true` : à jeun) pour une pesée. Il ne tient pas le jour. Corriger la
  date écrit le nouvel `id` et marque l'ancien `removed`.
- `note` : la note d'un jour, sans séance : `id` (`note-<date>`, une par jour), `date`, `text`, `updatedAt`,
  `removed?`. Elle ne change ni l'état du jour, ni les jours tenus, ni la fête ; écrire une note ne crée
  jamais d'imprévu. Notes Markdown du journal : `<date>-note.md` (`(effacé)` si effacée).

Une étape : `id` (stable), `slug?`, `label` (libellé au moment de la séance), `state` (`done` |
`skipped`), `planned?` et `done?` (doses), `redone?` (séries refaites, en plus du prévu), `adjusted?` (`true` si ajustée sur le téléphone),
`reason?` (`pain` | `time` | `other`, facultative pour une étape passée), `pain?` (douleur
signalée), `note?`.

**Étape propre** : faite à la dose prévue (ou plus), sans douleur signalée, avec une douleur de
séance absente ou de 3 ou moins. Une séance déclarée ne compte pas (elle n'a pas d'étapes) ; une
séance arrêtée compte seulement pour les étapes faites avant l'arrêt.

**Ligne vault** : « Copier pour le tableau » (Paramètres → Autres actions) copie une ligne par séance (pas les
activités) : `| AAAA-MM-JJ | titre | douleur | note |` ; `|` est échappé, les retours à la ligne
sont aplatis. « Copier pour le tableau » ignore les imprévus (et les activités) ; ils apparaissent dans le calendrier (page du jour)
et dans la note Markdown de `data/journal/`.

## Journal (ordinateur, `data/journal/`)

`pnpm pull` (USB) ou un dépôt sur la page `pnpm share` (wifi) fusionne un export dans
`data/journal/` : **une note par entrée**, `AAAA-MM-JJ-<séance ou activité>-<id>.md` (suffixe
`-2`, `-3`… si le nom est déjà pris). Le frontmatter est l'entrée telle quelle (validée au relu) ;
le corps est une lecture humaine régénérée (durée, douleur, note, étapes cochées ; pour un imprévu,
la ligne « Imprévu · <raison> · <issue> »), jamais relue.

Fusion par `id` : entrée absente → nouvelle note ; identique → ignorée ; même `id` au contenu
différent → la plus récente gagne : si l'entrée de l'export porte un `updatedAt` plus récent que
celui de la note (une note sans `updatedAt` compte comme la plus ancienne), **la note est
réécrite** ; si elle porte un `updatedAt` qui n'est pas plus récent, c'est un export périmé,
ignoré ; si elle n'a pas d'`updatedAt`, **conflit signalé**, la note existante reste. Le résumé
donne « N nouvelle(s), N mise(s) à jour, N déjà là » (puis les conflits). Export invalide ou note
existante illisible → refus, rien d'écrit.

Une note n'est jamais supprimée par `pull`. Un imprévu refait sur le téléphone après un `pnpm pull`
(même `id`, autre choix) remplace l'ancienne note s'il porte un `updatedAt` plus récent, sinon il
sort en conflit et l'ancienne note reste ; un imprévu annulé sur le téléphone n'est plus dans
l'export, mais sa note reste dans `data/journal/` : la supprimer à la main.

## Configuration (`studio.config.json`, gitignoré, facultatif)

```json
{ "backupDir": "/media/disque/sport", "phoneDir": "mtp://…/Download", "sharePort": 8765 }
```

- `backupDir` : dossier des archives de `pnpm backup` (disque externe de préférence) ; sans lui,
  `~/Sauvegardes/sport-studio`, créé au besoin, donc sur le même disque que `data/` ;
- `phoneDir` : URI gio du dossier `Download` du téléphone, si la détection automatique échoue ;
- `sharePort` : port de `pnpm share` (8765 par défaut).

Un champ inconnu est refusé.

## Semaine du programme

La semaine affichée se calcule depuis `start` : `semaine = (jours écoulés ÷ 7) + 1`, bornée.

- **avant** le début : semaine 1, présentée comme « à venir » ;
- **pendant** : semaine 1 à `weeks` ;
- **après** la fin : dernière semaine, présentée comme terminée.

## Commandes

| Commande                        | Rôle                                                                  |
| ------------------------------- | --------------------------------------------------------------------- |
| `pnpm compile`                  | Valide les notes et écrit `data/build/bundle.zip` (atomique) ; refuse les défauts de `pnpm exo:check`          |
| `pnpm migrate <dossier>`        | Migration unique depuis des scripts sources ; `--start AAAA-MM-JJ` ; refuse si `data/catalogue` ou `data/seances` contient déjà des notes |
| `pnpm exo:publish <slug>`       | Déplace un exercice (note et PNG) de `data/catalogue/` vers `catalogue/` ; retire la ligne « Migré du vault le … » et affiche le corps, la dose et `doseNote` publiés |
| `pnpm leak-guard`               | Refuse un commit touchant `data/` ou une note publique à champ perso (hook pre-commit) |
| `pnpm send`                     | Compile puis copie le bundle vers `Download/SportStudio/bundle.zip` du téléphone (USB, MTP via `gio`) ; téléphone absent → « copie à la main » |
| `pnpm pull`                     | Fusionne les `journal-*.json` de `Download/` et `Download/SportStudio/` du téléphone dans `data/journal/` ; ne supprime rien sur le téléphone ; un export refusé n'arrête pas les suivants |
| `pnpm share`                    | Compile puis sert, sur l'IP du réseau local, une page (QR dans le terminal) : télécharger le bundle, déposer le journal ; URL à jeton secret ; Ctrl-C ou 15 min sans échange pour arrêter |
| `pnpm backup`                   | Archive `data/` (sans `build/`, `captures/` ni `pdf/`, refaits par une commande) en `sport-data-AAAA-MM-JJ-HHMMSS.tar.gz` (droits 600) vers `backupDir`, chemin absolu hors du dépôt ; `backupDir` réglé mais absent → refus ; pas réglé → `~/Sauvegardes/sport-studio` |

Le corps d'une note publiée par `exo:publish` devient public : le relire avant de commiter.

Le bundle ne contient jamais le profil, le savoir, les propositions ni le journal.
