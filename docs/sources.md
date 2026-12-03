# Sources d'exercices

Les **sources** sont du matériel brut (vidéo, page web, PDF, planche d'images) dont on tire des
exercices pour le catalogue. Tout vit dans `data/sources/` (gitignoré, jamais commité, jamais
envoyé nulle part). Le code du dépôt ne contient aucune source.

## Outils externes

`pnpm source:add` s'appuie sur des programmes à installer sur l'ordinateur :

| Besoin | Outil |
| ------ | ----- |
| Vidéo (métadonnées, sous-titres, téléchargement) | `yt-dlp` |
| Vidéo (images clés), image `avif` (conversion en png) | `ffmpeg` |
| PDF (texte et pages en images) | `pdftotext` et `pdftoppm` (paquet `poppler-utils`) |

Une page web ou une image simple n'a besoin d'aucun outil.

## Ajouter une source : `pnpm source:add`

```bash
pnpm source:add <url|fichier|dossier> [--titre "…"] [--groupe]
```

Exemples :

```bash
pnpm source:add https://exemple.fr/page/
pnpm source:add https://exemple.fr/document.pdf
pnpm source:add ~/Images/planche.png
pnpm source:add ~/Images/planches --groupe --titre "Planches"
```

Le genre est reconnu d'après l'argument. Chaque source écrit un dossier `data/sources/<id>/`
avec un `source.md` (frontmatter : `genre`, `titre`, `url` pour une source distante ou `origine_fichier` + `empreinte` pour un fichier local, `cle`, `ajoutee`, `etat`) et :

| Genre | Écrit en plus |
| ----- | ------------- |
| vidéo (YouTube, Vimeo, Dailymotion) | `sous-titres.md` (français, sinon anglais ; sinon « aucun » et la commande le signale) et `images/NNN-mm-ss.jpg` (`NNN-h-mm-ss.jpg` au-delà d'une heure) : au plus 60 images clés, nommées d'après leur instant. La vidéo n'est jamais gardée. |
| page web | `texte.md` (texte de la page sans menu, décodé selon le jeu de caractères annoncé) et `images/` (au plus 40 images ; au-delà, une note le dit) |
| PDF (URL ou fichier) | `source.pdf`, `texte.md` et `pages/001.png`, `002.png`… (une image par page) |
| image | `images/<nom>.png` (ou `.jpg`, `.webp`) ; `avif` est converti en png. Une image distante peut aussi être un `.gif` ; un dossier local ignore les gif |

### Dossier d'images

Sans `--groupe`, un dossier donne **une source par image**. Avec `--groupe`, tout le dossier
est **une seule source** (`--titre` nomme ce groupe ; sans `--groupe` et plusieurs images, `--titre`
est ignoré et une note le dit). Les images identiques (même contenu) ne comptent qu'une fois.

### Doublons

Une source déjà ajoutée (même URL, ou même contenu pour un fichier) n'est jamais recréée :

```text
déjà là : data/sources/<id>
```

Les nouvelles sources sont annoncées par `écrite : data/sources/<id>`, les remarques par
`note : …`.

### Tout ou rien

Chaque source est préparée dans un dossier temporaire, validée, puis renommée d'un coup. Sur
échec (site qui refuse, outil absent, fichier invalide), la commande affiche la cause puis
`source refusée, rien d'écrit` : aucun dossier à moitié rempli ne reste.

## L'index : `pnpm source:index`

```bash
pnpm source:index
```

Écrit `data/sources/INDEX.md` : une ligne par source (genre, état, exercices repérés par la
fiche). Il est aussi mis à jour après chaque `source:add` qui écrit. La commande échoue (code 1)
et affiche `fiches invalides : N` si une fiche est illisible ; la ligne concernée porte l'erreur.

## La boucle : sources, fiche, catalogue

1. **`source:add`** : la source arrive à l'état `brute`.
2. **Skill `sources`** : lit la source (texte et images), écrit `data/sources/<id>/fiche.md`
   (exercices repérés, consignes réécrites, savoir repéré, idées de séance) et passe l'état à
   `lue`. Il propose, l'utilisateur décide.
3. **Tri** (skill `sources`) : chaque exercice repéré est comparé au catalogue (`nouveau`,
   `doublon`, `enrichit`, `ajoute`, `refuse`) ; l'état passe à `triee` quand tout est tranché.
4. **Skill `catalogue`** : crée ou enrichit la note d'exercice depuis la fiche (type parmi
   `renfo`, `mobilite`, `souplesse`, `bureau`, `kine`, `cardio`, `equilibre`), avec sa posture.

États d'une source : `brute` (ajoutée) → `lue` (fiche écrite) → `triee` (exercices tranchés).

Les skills n'écrivent que dans `data/sources/` (et le catalogue pour `catalogue`) et ne lisent
jamais le profil, le journal ni les conseils. Les avertissements d'une source sont cités tels
quels, jamais reformulés en conseil.
