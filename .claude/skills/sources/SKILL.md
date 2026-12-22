---
name: sources
description: Sources d'exercices du studio (vidéos, pages web, PDF, images) dans data/sources/. Ajouter, lire en fiche, trier contre le catalogue, passer la main au skill catalogue. Utiliser pour « lis les sources », « traite <source> », « qu'est-ce qu'il reste à trier », « ajoute cette source ».
---

# sources

Transforme des sources brutes (vidéo, page, PDF, planche d'images) en **fiches** d'exercices
repérés, puis aide à les trier contre le catalogue. Le skill **propose**, l'utilisateur
**décide**. Il décrit une méthode : aucun fait du profil ne s'y écrit.

**Écrit seulement dans `data/sources/`** (gitignoré, jamais commité). La création des notes
d'exercice appartient au skill `catalogue`.

**Interdit : `data/profil/`, `data/journal/`, `data/conseils/`.** Ni lecture pour choisir ou
ordonner, ni dans une requête. Pas de diagnostic, pas d'hypothèse sur une cause, pas de
traitement. Les avertissements de la source (« arrêter si douleur »…) restent cités tels quels
dans la fiche.

## Lectures d'abord

1. `app/domain/schema.ts` : `EXERCISE_TYPES` et `EQUIPMENT` (valeurs autorisées ; toujours les
   relire là, jamais de mémoire).
2. `app/domain/source.ts` et `app/domain/source-fiche.ts` : formats de `source.md` et de la fiche.
3. `data/sources/INDEX.md` : sources et états (`brute` → `lue` → `triee`).
4. `catalogue/` et `data/catalogue/` : slugs et noms existants (pour le tri).

## 1. Ajouter (« ajoute cette source »)

Lancer pour ce que l'utilisateur donne :

```text
pnpm source:add <url|fichier|dossier> [--titre "…"] [--groupe]
```

- URL de vidéo ou de page, fichier (image, PDF), dossier d'images (une source par image ;
  `--groupe` = une seule source pour tout le dossier).
- Relayer tel quel les lignes `écrite : data/sources/<id>`, `déjà là : data/sources/<id>` et
  `note : …`. Une source déjà là n'est jamais recréée. Sur échec : « source refusée, rien
  d'écrit » ; redonner le message, ne rien contourner.
- Ensuite, proposer de la lire (étape 2).

## 2. Lire une source `brute` (« lis les sources », « traite <source> »)

1. Lire `data/sources/<id>/source.md`, puis le texte : `texte.md` (page, PDF) ou
   `sous-titres.md` (vidéo ; `sous_titres: aucun` = images seules).
2. Regarder les images : **toutes** pour une planche ou un PDF (`pages/`) ; pour une vidéo, les
   images clés (`images/`) proches des instants où les sous-titres décrivent un exercice.
3. Écrire `data/sources/<id>/fiche.md`. Statut `nouveau` partout à ce stade.

   ```markdown
   ---
   source: <id>
   exercices:
     - nom: <nom français proposé>
       nom_origine: <nom dans la source, si différent>
       statut: nouveau
   ---

   ## <nom français proposé>

   - type : <un des 7 types>
   - zones : <zone>, <zone>
   - matériel : <valeurs de EQUIPMENT, ou aucun>
   - dose indiquée : <ce que dit la source>
   - consignes :
     - Départ : <position de départ, réécrite>
     - Geste : <ce qui bouge, sens, retour>
   - image : images/<fichier> (posture visible)

   ## Savoir repéré

   - <principe> (<horodatage mm:ss ou page>)

   ## Idées de séance

   - <idée d'enchaînement, en une ligne>
   ```

   - `<id>` du frontmatter = `id` de `source.md`. Un exercice = un bloc de frontmatter et une
     section `##` du même nom.
   - 4 à 7 consignes **réécrites** avec ses mots, jamais recopiées de la source, avec les neuf mots
     du skill `catalogue` (Départ, Pieds, Jambes, Hanches, Dos, Bras, Regard, Geste, Souffle). Ce que
     la source ne dit ni ne montre : le signaler, ne pas l'inventer.
   - `type` parmi les 7 types, `zones[]` libres, `equipment[]` seulement dans `EQUIPMENT` ; une porte, une barre ou un montant se dit dans la fiche (champ `needs` de la note).
     Matériel absent de la liste : le noter dans la fiche, ne pas l'inventer en valeur.
   - Image : chemin de la ou des images de la source qui montrent la posture ; aucune → le dire.
   - **Savoir repéré** reste dans la fiche, avec horodatage ou page. Il n'est **jamais promu**
     dans `data/savoir/` : cette base exige `origine: web` sur la liste blanche
     (`app/domain/savoir-sources.ts`), ce qu'une source personnelle n'est pas. Jamais un point
     médical présenté comme un fait : le citer comme « dit par la source ».
4. Passer `etat: lue` dans `source.md`, puis `pnpm source:index`.

## 3. Trier (« qu'est-ce qu'il reste à trier »)

Comparer chaque exercice repéré à `catalogue/` et `data/catalogue/` (slug, nom, type, zones).
Montrer un tableau :

| exercice repéré | proposé | slug |
| --------------- | ------- | ---- |
| `<nom_origine>` | `<nom>` | `nouveau` / `doublon de <slug>` / `enrichit <slug>` |

L'utilisateur corrige. Écrire alors statuts et slugs dans la fiche (`doublon` et `enrichit`
exigent `slug`), passer `etat: triee`, lancer `pnpm source:index` (signale `fiches invalides`
le cas échéant ; corriger).

## 4. Passer la main au skill `catalogue`

Un exercice, ou un petit lot, à la fois : « depuis une fiche » dans `catalogue` (nouveau),
« reprends <slug> » pour `enrichit`. Une fois la note écrite, mettre à jour la fiche :
`statut: ajoute`, `slug: <slug>`, `image_a_faire: true` tant que le PNG manque (on l'ôte une
fois l'image écrite). Exercice refusé par l'utilisateur : `statut: refuse`. Puis
`pnpm source:index`.

## Règles

- Les sources sont copiées en entier sous `data/sources/<id>/` ; rien ne va vers `catalogue/`
  sans passer par le skill `catalogue` et l'accord de l'utilisateur.
- Aucune requête réseau hors `pnpm source:add` sur l'URL donnée.
- Ne jamais lancer `pnpm exo:publish`.
- Répondre court, en français, avec le vocabulaire du `CLAUDE.md`.
