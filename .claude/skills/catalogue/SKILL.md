---
name: catalogue
description: Catalogue d'exercices du studio. Mode nouveau (« ajoute un exercice … ») : propose la fiche, donne le prompt Gemini, nettoie le PNG avec `pnpm exo:image`, écrit la note après accord. Mode reprise (« reprends <slug> ») : propose des ajouts et corrections à une note existante, nouvelle image si fournie. N'écrit que dans `catalogue/` et `data/catalogue/`.
---

# catalogue

Le skill **propose**, l'utilisateur **décide**. Il décrit une méthode : aucun fait du profil ne
s'y écrit. Il n'écrit que dans `catalogue/` et `data/catalogue/` (note et PNG). À la main,
l'utilisateur génère l'image lui-même et donne le chemin du PNG ; en série, `pnpm exo:generer`
appelle l'API Gemini (voir « Génération en série »), jamais sans `--oui` de l'utilisateur.

Répondre court. Pas de diagnostic, pas d'hypothèse sur une cause, pas de conseil de traitement.

## Lectures d'abord

1. `app/domain/schema.ts` : champs, types, matériel et lieux autorisés (`ExerciseFrontmatter`).
2. Le catalogue (`catalogue/`, `data/catalogue/`) : éviter les doublons de slug ou de nom,
   décrire avec les neuf mots (plus bas), même si les notes voisines ne les ont pas encore.
3. `docs/donnees.md` : format d'une note d'exercice.
4. `data/sources/<id>/fiche.md` quand l'exercice vient d'une source (skill `sources`) : nom,
   type, zones, matériel, dose, consignes et image proposés.

## Mode nouveau (« ajoute un exercice … »)

1. Proposer **en une fois** : slug (`a-z`, `0-9`, `-`), `name`, `type`, `zones[]`, `movement` (renfo
   seulement), `muscles`, `joints[]` (voir « Geste, muscles, articulations »), `equipment[]`, `needs[]?` (porte, barre, montant : tout ce que le geste exige du lieu, toujours déclaré), `place?`, `dose` par défaut **générique** (celle qu'on donnerait à n'importe qui), 4 à 7
   consignes (voir « Décrire un exercice : les neuf mots »), `gaps[]` pour un étirement ou une posture tenue (2 à 4 écarts de forme
   visibles, en deux ou trois mots : « Dos rond » ; ce qu'on voit, jamais une sensation ni une
   douleur ; pas plus qu'utile), `side` pour un exercice par côté (`word` : la partie nommée avec le côté ; `shown` :
   le côté que montre l'image ; laisser vide si on hésite), et les postures prévues (nombre, `label`, vue). L'utilisateur corrige.
   Pour un test à paliers (`data/reperes/`), `images` liste une posture par palier, dans l'ordre, ou
   `null` quand un palier n'en a pas ; la posture montre le résultat à reconnaître.
2. Donner le prompt Gemini ci-dessous : une copie par posture, seule la dernière ligne change.
3. L'utilisateur dépose le PNG (chemin donné dans la conversation) : lancer
   `pnpm exo:image <png> <slug> --couleur` (`--posture <n>` pour la 2e image et suivantes, n ≥ 2). En cas
   de refus, expliquer (table ci-dessous) et redonner le prompt avec la correction utile. Image
   acceptée : `pnpm postures:encre --ecrire` la passe à l'encre (voir « Passage à l'encre »).
4. Écrire `data/catalogue/<slug>.md` après accord : `private: true`, `postures[]` (`image`,
   `label`), consignes = liste en tête du corps.
5. `pnpm compile` ; signaler toute erreur et la corriger.

### Depuis une fiche (« ajoute <exercice> de la source <id> »)

Même déroulé que ci-dessus, mais la fiche **pré-remplit** la proposition (slug dérivé du nom,
`name`, `type`, `zones[]`, `equipment[]`, dose, consignes) ; geste, muscles et articulations ne
sont pas dans la fiche : les proposer ici. L'utilisateur corrige. Dose
générique, jamais celle de l'utilisateur. La note **ne cite pas la source** (ni nom, ni URL,
ni id). Si la source montre la posture, utiliser le prompt « avec image modèle » (voir plus
bas). PNG pas encore fait : la note s'écrit avec `postures: []` (valide, l'exercice s'affiche
sans posture) ; le `label` prévu et le prompt vont dans `data/travail/postures-a-generer.md`, et
la posture entre dans `postures[]` quand `pnpm exo:image` a écrit le PNG. Après l'écriture de la
note, mettre à jour `fiche.md` : `statut: ajoute`, `slug`,
`image_a_faire: true` tant que le PNG manque (puis l'ôter), puis `pnpm source:index`.

## Mode reprise (« reprends <slug> »), un exercice à la fois

1. Lire la note et son image. Dire ce qui manque : zones vides, geste (renfo),
   muscles ou articulations absents, consignes sans les neuf mots
   utiles (départ, dos, regard, sens du geste…), état nommé sans image, image opaque
   ou hétérogène. Pour l'image, donner le prompt si l'utilisateur veut la refaire.
2. Proposer un **avant / après** du frontmatter et des consignes : ajouts et corrections seulement.
   Aucune consigne n'est effacée ni réécrite sans accord explicite sur cette consigne. Le reste
   du corps (notes libres, ligne « Migré du vault ») est gardé tel quel.
3. Image : seulement si l'utilisateur fournit un nouveau PNG généré au prompt ; sinon l'ancienne
   reste. Une reprise d'image = une
   nouvelle image Gemini. Scinder une ancienne image à deux temps (gauche · droite, départ ·
   arrivée) = deux nouvelles images, `pnpm exo:image` pour chacune, et `postures[]` mis à jour
   (un `label` par image).
4. Écrire après accord, à l'endroit où la note vit déjà (`catalogue/` ou `data/catalogue/`) ;
   `pnpm compile`, et `pnpm leak-guard` si la note est dans `catalogue/`.

`pnpm exo:image` n'écrit que l'image, jamais la note : ajouter ou modifier `{image, label}` dans
`postures[]` se fait ici, avec accord, dans le même pas que l'écriture de la note.

## Nommer un exercice

Le nom dit le geste ou la position, comme on le dirait à voix haute : « Grenouille », « Pont sur une
jambe ». Pas de tiret long, de numéro cerclé, de parenthèse ni de barre (« Hanche 90/90 » passe), pas
de « actif » ni « passif » : la tenue se lit dans la dose et dans le Geste. Deux exercices ne portent
jamais le même nom. Le libellé d'une étape de séance reprend le nom, ou le raccourcit selon la même
règle ; seule une version voulue de l'exercice garde son propre libellé (« Pompes au mur »). Le libellé
d'une posture dit la position montrée (« En bas »), pas le nom. `pnpm exo:check` liste en « à vérifier »
les libellés qui diffèrent du nom : après un changement de nom, y chercher l'ancien.

Après toute écriture : `pnpm exo:check` ne doit rien dire sur la note touchée.

## Décrire un exercice : les neuf mots

Un coach place le corps avant de lancer le geste. Les consignes font pareil : une ligne par mot,
toujours dans cet ordre (`CUE_WORDS`, `app/domain/cue.ts` ; l'appli met le mot en gras).

| Mot | Ce que la ligne dit |
| --- | --- |
| **Départ** | position de départ, appuis, où sont les mains |
| **Pieds** | écart, direction, à plat ou sur la pointe |
| **Jambes** | genoux pliés ou tendus, laquelle bouge |
| **Hanches** | hauteur, direction, ce qui ne bascule pas |
| **Dos** | plat, droit, penché ; ce qui reste immobile |
| **Bras** | coudes, mains, épaules pendant le geste |
| **Regard** | où poser les yeux (c'est lui qui place la tête) |
| **Geste** | ce qui bouge, dans quel sens, jusqu'où, et le retour |
| **Souffle** | quand souffler, ou le rythme |

- Forme : `- Dos : plat, immobile`. Le mot exact, avec sa majuscule, puis « : ».
- 4 à 7 lignes, une idée courte par ligne. **Départ** et **Geste** toujours ; les autres seulement
  s'ils changent quelque chose dans cet exercice. Jamais de ligne pour remplir.
- Un repère visible plutôt qu'une sensation : « Regard : vers le sol, entre les mains », pas
  « nuque neutre ».
- **Geste** répond aux questions qu'on se pose en le faisant : dans quel sens, combien de chaque
  côté, remonte-t-on ou reste-t-on plié au milieu, que fait-on au retour.
- Dose tenue sans répétitions (`hold` seul) : **Geste** dit « tenir », « rester » ou « continuer
  jusqu'à la fin du temps ».
- Les images montrent chaque état nommé : « Fermé · Ouvert » = deux images. Il en manque une : le
  dire.
- Vérifier : quelqu'un qui n'a jamais vu l'exercice peut-il le faire avec ces lignes seules ?

```markdown
- Départ : sur le dos, genoux pliés, bras le long du corps
- Pieds : à plat, écartés comme les hanches
- Dos : il décolle et se repose d'un bloc
- Regard : vers le plafond
- Geste : monter le bassin jusqu'à aligner épaules, hanches et genoux, puis redescendre au sol
- Souffle : souffler en montant
```

Une ancienne note sans ces mots reste valide ; elle se reprend en mode reprise, avec accord.

## Geste, muscles, articulations

À remplir pour **toute nouvelle note** ; valeurs fermées dans `app/domain/schema.ts` (`MOVEMENTS`,
`MUSCLES`, `JOINTS`), jamais une valeur inventée.

- `movement` : un seul, **renfo seulement** (refusé ailleurs). Aucun ne convient : ne pas
  forcer le plus proche (il fausserait le compte des séries) ; proposer une valeur de plus dans
  `MOVEMENTS`, car la compilation refuse une note de renfo sans geste.
- `muscles: { principal, aide }` : 1 à 3 principaux (ceux qui font le geste), 0 à 4 en aide, sans
  doublon entre les deux. Souplesse : le muscle **étiré** en principal.
- `joints` : celles qui bougent ou portent nettement, pas toutes celles du corps.
- `zones[]` reste rempli comme avant (recherche, règle des 48 h).

C'est une lecture du geste d'après la posture et les consignes, pas une mesure : signaler un doute,
n'en déduire rien de médical.

## Règles communes

- La note décrit l'exercice **pour n'importe qui**. Tout ce qui concerne l'utilisateur (son
  dosage, son palier, ses statuts, une douleur, un avis de soignant) est refusé dans la note et
  renvoyé vers le coach (conseil) ou le studio (séance).
- Aucun diagnostic, aucune cause, aucun traitement dans les consignes.
- Ne jamais toucher à `data/seances/`, `data/programmes/`, `data/conseils/`.
- Ne jamais lancer `pnpm exo:publish` : publier est une décision de l'utilisateur.

## Prompt Gemini

Pas de « fond transparent » dans le prompt : Gemini dessine alors un faux damier opaque. On
demande un fond blanc pur uni, `exo:image` fait la transparence. Copier le bloc, remplacer la
dernière ligne.

Style : couleur, le même personnage que les postures déjà au catalogue. Joindre toujours à
Gemini, en **1re image**, une posture existante comme référence de style (au choix de
l'utilisateur, par défaut une vue de profil en corps entier, ex. `renfo-pompe.png`), prise dans
`data/archives/postures-couleur/` (le catalogue, lui, est à l'encre). Lancer
`pnpm exo:image` avec `--couleur`. Rien de blanc sur le personnage : `--couleur` rend
transparentes les zones blanches enclavées.

```text
Illustration d'exercice au poids du corps, dans le même style et avec le même personnage que la
1re image jointe : homme adulte, cheveux châtains courts, t-shirt bleu, short gris foncé, baskets
bleues ; dessin vectoriel propre, contour sombre fin, aplats de couleur avec ombrage doux. Aucun
blanc sur le personnage ni sur le matériel. Une seule personne, une seule posture, corps entier
dans le cadre. Une seule illustration : jamais d'affiche, de planche, de grille, de carte ni de
titre. Une marge blanche tout autour : rien ne touche le bord, même en gros plan.
Fond : blanc pur uni (#FFFFFF), pas de sol, pas d'ombre portée, pas de décor.
Jamais de texte, de lettres, de chiffres, de flèches, de logo ni de filigrane.
Matériel éventuel (chaise, élastique, mur…) dessiné dans le même style, en gris clair.
Respecter exactement les angles et positions décrits à la ligne « Posture ».
Posture : <angles et appuis précis, ex. « buste à l'horizontale »>, vue de <profil|face|trois-quarts>
```

### Variante avec image modèle

Quand l'exercice vient d'une fiche dont une image montre la posture : l'utilisateur joint cette
image source à Gemini en **2e image** (après la référence de style), et on ajoute, **juste
avant** la ligne `Posture :`, la ligne exacte :

```text
Reprendre uniquement la posture de la 2e image jointe ; ignorer ses couleurs, son style, son texte, ses flèches, son logo.
```

**L'image modèle l'emporte sur le texte** : Gemini recopie sa posture. La choisir déjà dans la
posture voulue (une photo réelle de préférence), et n'écrire à la ligne `Posture :` que ce qu'elle
montre. Une ligne « Différence avec le modèle : … » est permise **seulement** quand elle change un
appui ou un objet (banc, mur, chaise), jamais la posture du corps ni la vue. Au premier échec, un
autre modèle. Posture différente = autre image modèle, ou pas de modèle.

**Postures de test (repères)** :

- Image modèle **dès le premier envoi** : sans modèle, le premier envoi rate une posture sur deux
  environ. Photos de référence dans `postures-modeles/<source>-<réf>.png`, jamais publiées.
- Source trop petite : recadrage agrandi (suffixe `-grand`). Posture absente des photos : modèle
  fait main `repere-<nom>.png`.
- Deux états d'un test (souplesse) : **même cadrage, même vue**, une image par état.
- Puis `pnpm exo:image --couleur`, puis `pnpm postures:encre`, comme pour tout exercice.

Le reste du prompt et `pnpm exo:image` sont inchangés. Posture absente de la source : prompt
sans image modèle.

Image rendue en affiche ou avec un titre : redemander « une seule illustration, sans texte ni
cadre » ; à défaut, recadrer la figure à la main avant `exo:image`. Deux temps dans une même
image : la couper en deux.

Un exercice à plusieurs temps (départ / arrivée, gauche / droite) = plusieurs images, une par
posture, chacune avec son `label` dans `postures[]`.

## Génération en série (`pnpm exo:generer`)

Pour les postures du suivi `data/travail/postures-a-generer.md` (cases `- [ ]`). Clé
`GOOGLE_API_KEY` dans `.env.local` (ignoré par git), facturation active. Le prompt est celui
ci-dessus (règles + 1re image de style + 2e image modèle s'il y en a une + ligne « Posture »),
écrit dans `app/domain/posture-gen.ts`.

1. `pnpm exo:generer envoyer --max 50` : liste et coût estimé, **rien envoyé**. Montrer le
   coût ; lancer avec `--oui` seulement quand l'utilisateur l'a accepté. Par défaut modèle
   `lite` en mode lot (le moins cher, moitié prix, rendu en quelques minutes à 24 h) ;
   `--direct` pour tout de suite au plein tarif.
   Choisir les postures : `--seulement <slug-n>,<slug-n>` à la place de `--max`, dans cet ordre, même
   déjà passées dans un ancien lot ; refusé si l'une attend encore dans un lot envoyé.
2. `pnpm exo:generer suivre` : une fois terminé, images et planches numérotées
   `data/travail/generees/<lot>/planche-<n>.png` (12 postures par planche, image modèle ou case
   « sans modèle » à gauche, image générée à droite ; `planche <lot>` les refait sans appel).
   Relire contre la ligne « Posture » du suivi, qui l'emporte sur l'image modèle (vue, côté).
3. `pnpm exo:generer poser <lot> --sauf 2,5` : les numéros rejetés par l'utilisateur restent à
   refaire ; les autres passent par `exo:image --couleur`, entrent dans `postures[]` de la note
   et sont cochés au suivi. Une image remplacée est d'abord copiée, avec son original en couleur, dans
   `data/archives/postures-remplacees/` ; le libellé déjà dans la note ne change pas. Puis `pnpm postures:encre --ecrire`.
4. `pnpm exo:generer refaire <lot>` : les rejetées, refusées ou en erreur, en direct avec le
   modèle `flash` (meilleur sur les postures complexes, deux fois plus cher) ; `--oui` encore.
5. `pnpm exo:generer depenses` : total estimé (le vrai montant est dans la console Google
   Cloud).

## Passage à l'encre (`pnpm postures:encre`)

L'image est **générée en couleur**, puis convertie : figure en encre, flèches de mouvement rouges
ou orange en rouille. `--ecrire` garde l'original dans `data/archives/postures-couleur/` et ne
touche pas aux images déjà converties : la commande se relance sans risque après chaque ajout.
Regarder les images listées « À regarder ». Une flèche bleue ou noire devient de l'encre : la
demander rouge dans le prompt, ou la désigner après coup, sans regénérer :
`pnpm postures:encre <image.png> --fleche x,y,l,h [--efface x,y,l,h] [--ecrire]` (rectangle en pixels
autour de la flèche ; `--efface` ôte un texte incrusté). Même remède quand le rouge déborde sur la
figure : l'image est refaite depuis l'original en couleur.

## Image de référence provisoire (`pnpm postures:reference`)

Une position n'a pas d'image et la génération attend : poser une référence en attendant.

1. **Dessin maison d'abord** : une posture du catalogue montre déjà la position. La **copier** sous
   le nom du slug (`<slug>-<n>.png`), avec son original dans `data/archives/postures-couleur/` ; jamais
   le même fichier cité par deux notes (supprimer un exercice efface ses images).
2. Sinon une photo (`data/travail/postures-modeles/`, sources) :
   `pnpm postures:reference <photo> <sortie.png> [--recadre x,y,l,h] [--efface "x,y x,y x,y"]` la
   détoure en gris sur fond blanc (`--efface` blanchit un reste de tapis ou de décor), puis
   `pnpm exo:image … --couleur` et `pnpm postures:encre <nom.png> --ecrire` (nom seul, sans dossier).
3. Regarder chaque image sur fond crème. Elle contredit le texte : ne pas la poser.
4. Le libellé dit ce que l'image montre. La case de génération reste ouverte dans
   `data/travail/postures-a-generer.md`, les défauts vont dans `data/travail/postures-a-reprendre.md`.

Photo d'un tiers : usage privé, note `private: true`, **jamais `pnpm exo:publish`**. Un filigrane ne
s'efface pas : prendre une autre référence. Une image remplacée est gardée dans `data/archives/`.

## Refus de `pnpm exo:image`

Un refus affiche le message puis « image refusée, rien d'écrit » (code de sortie 1). Le succès
affiche `<chemin> écrite (<l>×<h>, <n> Ko)`, suivi de ` — remplacée` si une image existait
(c'est la reprise : l'ancienne reste récupérable dans git), puis des lignes `note : …`.

| Message | À dire / corriger dans le prompt |
| --- | --- |
| `fond pas uni : regénérer avec le prompt du skill catalogue (fond blanc pur uni)` | Le fond n'est pas un blanc uni : dégradé, ombre, sol, ou figure trop coupée au bord. Insister sur « fond blanc pur uni #FFFFFF, aucun décor, aucun dégradé, aucune ombre, corps entier dans le cadre ». Gros plan coupé au bord (bras, table) : ajouter une marge blanche (`magick … -bordercolor white -border 60`) puis relancer |
| `couleurs : regénérer avec le prompt du skill catalogue (gris uniquement)` | `--couleur` oublié : relancer avec `--couleur` (les postures sont en couleur) |
| `faux damier : regénérer sur fond blanc uni` | Ne pas demander de transparence ; redemander « fond blanc pur uni » |
| `image vide après détourage` | L'image est toute blanche ou toute de la couleur du fond : regénérer avec un personnage en couleur à contour sombre |
| `pas un PNG` | Gemini enregistre souvent en JPEG : convertir (`magick image.jpeg image.png`) |
| `slug invalide (a-z, 0-9, -)` | Corriger le slug (minuscules, chiffres, tirets) |
| `--posture : entier ≥ 2` | `--posture` prend un entier de 2 ou plus (la 1re image n'en a pas) |

Notes non bloquantes (image écrite) :

- `logo retiré dans un coin` : un petit élément détaché en coin a été retiré (filigrane Gemini).
  Vérifier l'image ; si c'était une partie du dessin, regénérer.
- `petite source (<l>×<h>) : gardée sans agrandissement` : demander une image plus grande si la
  netteté compte.
- `fichier lourd (<n> Ko)` : sans conséquence ; simplifier le dessin si cela se répète.
