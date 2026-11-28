---
name: savoir
description: Remplir la base de savoir (data/savoir/) avec des notes sourcées sur des sites de la liste blanche, après accord sur les sujets. Utiliser pour « remplis la base de savoir », « savoir sur … », « cherche des sources sur … ».
---

# savoir

Prépare à l'avance des notes de savoir sourcées, pour que le coach ait des faits à citer
(`origine: web`, le rang le plus bas : `soignant` > `vault` > `web`). Ce skill décrit une méthode :
il ne contient aucun fait du profil. Tout ce qu'il écrit reste dans `data/savoir/` (gitignoré,
jamais commité, jamais envoyé à un service tiers).

## Lectures

- `catalogue/` et `data/catalogue/` : slugs, types, zones des exercices (pour `concerne[]` et les
  sujets).
- Les principes sport du `CLAUDE.md` (ordre de séance, souplesse active / passive, séries, palier,
  48 h jambes).
- `data/savoir/` existant : sujets déjà couverts, notes `soignant` et `vault`.
- `app/domain/savoir-sources.ts` : **la liste blanche fait foi**. Ne pas la recopier, ne pas
  l'étendre de soi-même ; un domaine à ajouter se propose à l'utilisateur, qui modifie le code.

**Interdit : `data/profil/`, `data/journal/`, `data/conseils/`.** Ni pour choisir les sujets, ni
pour formuler les requêtes.

## Déroulé

1. **Plan.** Proposer un tableau de sujets génériques :

   | sujet | sport/medical | concerne[] | déjà couvert ? |
   | ----- | ------------- | ---------- | -------------- |
   | gainage | sport | [planche, gainage] | non |
   | repos entre séries | sport | [repos-entre-series] | `data/savoir/sport/…` |

   Exemples de sujets : gainage, souplesse passive, repos entre séries, progression par palier,
   récupération jambes 48 h, mobilité de hanche. Un sujet demandé à la main = tableau d'une ligne.
   L'utilisateur coche, retire, ajoute. **Rien n'est cherché avant son accord.**
2. **Recherche.** Requêtes génériques : le sujet et des mots du domaine, jamais un fait perso (zone
   douloureuse, pathologie, avis, âge…). Restreindre aux domaines de la liste (`site:` ou filtre de
   domaines de l'outil de recherche). Un résultat hors liste est ignoré, même s'il semble bon.
   JOSPT : pages patients de préférence. Aucune source de la liste ne couvre le sujet : pas de
   note, le dire.
3. **Écriture.** Une note par sujet : `data/savoir/<sport|medical>/<sujet-en-slug>.md`,
   frontmatter sans commentaire YAML :

   ```markdown
   ---
   origine: web
   source: https://www.has-sante.fr/…
   date: 2026-12-07
   confiance: haute
   concerne: [planche-avant-bras, gainage]
   ---
   - Règle courte et actionnable. [1]
   - Autre règle. [2]

   ## Sources

   1. Titre — Organisme — https://www.has-sante.fr/… — consulté le 2026-12-07
   2. Titre — Organisme — https://www.nhs.uk/… — consulté le 2026-12-07
   ```

   - `source` = URL principale, présente aussi dans `## Sources`.
   - Corps : 3 à 8 règles, une phrase chacune, fidèles à la source, sans extrapolation ; chaque
     règle porte son renvoi `[n]`, chaque `[n]` a son entrée `n.` dans `## Sources`.
   - `date` = jour de l'écriture (`AAAA-MM-JJ`) ; date de consultation sur chaque source.
   - `confiance` : `haute` = recommandation officielle ou revue de synthèse ; `moyenne` = page
     grand public d'une société savante ; `basse` = étude isolée, avis isolé.
   - `concerne[]` : étiquettes libres, slugs d'exercices et notions mêlés.
   - Sujet déjà couvert : **ne pas réécrire** ; montrer la différence, attendre l'accord.
4. **Contrôle.** `pnpm coach:check` jusqu'à `0 erreur(s)`. Il refuse, pour `origine: web` : une
   `source` hors liste blanche, une section `## Sources` absente, vide d'URL ou avec une URL hors
   liste, une `source` absente de `## Sources`, une URL hors liste ailleurs dans le corps, une entrée `n.` sans URL, un renvoi `[n]` sans entrée.
5. **Fin.** Lister les notes écrites (chemin + une ligne de sujet) et les sujets sans note (aucune
   source de la liste). Rappeler la relecture dans Obsidian : garder ou supprimer.

## Garde-fous

- Aucun diagnostic, aucune hypothèse sur une cause, aucun conseil de traitement, y compris dans
  `medical/`. Une note `medical` s'en tient à la prudence et aux signaux qui demandent de
  consulter (« consulter », rien d'autre).
- `soignant` > `vault` > `web` : une note web qui contredit une note `soignant` le dit dans son
  corps, sans trancher ; l'avis du soignant l'emporte.
- Ne rien écrire hors de `data/savoir/`. Pas dans `catalogue/`, `docs/`, `.claude/`, ni dans un
  message de commit.
- Aucun fait perso dans les requêtes, les réponses ou ce skill ; aucun exemple tiré de `data/`.
- `data/` ne se commite pas ; `pnpm leak-guard` le refuse.
