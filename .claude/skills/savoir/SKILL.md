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

   | sujet | sport/medical/nutrition | concerne[] | déjà couvert ? |
   | ----- | ----------------------- | ---------- | -------------- |
   | gainage | sport | [planche, gainage] | non |
   | repos entre séries | sport | [repos-entre-series] | `data/savoir/sport/…` |

   Exemples de sujets : gainage, souplesse passive, repos entre séries, progression par palier,
   récupération jambes 48 h, mobilité de hanche. Un sujet demandé à la main = tableau d'une ligne.
   Où ranger : `sport` = l'entraînement ; `nutrition` = repères d'alimentation pour tout le monde ;
   `medical` = tout ce qui touche un symptôme, un médicament ou « quand consulter », même si le
   sujet est alimentaire.
   L'utilisateur coche, retire, ajoute. **Rien n'est cherché avant son accord.**
2. **Recherche.** Requêtes génériques : le sujet et des mots du domaine, jamais un fait perso (zone
   douloureuse, pathologie, avis, âge…). Restreindre aux domaines de la liste (`site:` ou filtre de
   domaines de l'outil de recherche). Un résultat hors liste est ignoré, même s'il semble bon.
   JOSPT : pages patients de préférence. Aucune source de la liste ne couvre le sujet : pas de
   note, le dire.
3. **Écriture.** Une note par sujet : `data/savoir/<sport|medical|nutrition>/<sujet-en-slug>.md`,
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
   liste, une `source` absente de `## Sources`, une URL hors liste ailleurs dans le corps, une entrée `n.` sans URL, un renvoi `[n]` sans entrée ;
   une entrée PubMed sans « résumé seulement » ; une `source` PubMed en `confiance: haute` ; dans
   `medical/`, une ligne qui renvoie à un résumé PubMed sans renvoi à un organisme sur la même ligne.
5. **Fin.** Lister les notes écrites (chemin + une ligne de sujet) et les sujets sans note (aucune
   source de la liste). Rappeler la relecture dans Obsidian : garder ou supprimer.

## Lire une source

- Garder le texte brut de la page, avec en tête son URL finale et son titre réel. L'URL et le titre
  de la note viennent de là : jamais d'URL devinée.
- Une citation n'entre dans la note que retrouvée **mot pour mot** dans ce texte brut. Jamais de
  résumé automatique.
- Page non ouverte (site bloqué, extrait de moteur de recherche) : pas de citation.

## Résumé PubMed

Une notice PubMed ne donne que le résumé de l'étude. Trois règles :

1. L'entrée cite l'adresse de la notice et écrit « résumé seulement » :
   `3. Titre — auteur, année — https://pubmed.ncbi.nlm.nih.gov/<PMID>/ — résumé seulement — consulté le AAAA-MM-JJ`
2. `confiance` n'est jamais `haute` quand la source principale est une notice : `moyenne` pour une
   revue ou une méta-analyse, `basse` pour une étude ou un cas isolé.
3. Une règle d'une note `medical` ne repose jamais sur un résumé seul : la même ligne renvoie aussi
   à une page d'organisme.

## Garde-fous

- Aucun diagnostic, aucune hypothèse sur une cause, aucun conseil de traitement, y compris dans
  `medical/`. Une note `medical` s'en tient à la prudence et aux signaux qui demandent de
  consulter (« consulter », rien d'autre).
- Alimentation : une note ne propose jamais jeûne, monodiète, cure, purge, complément ni
  médicament ; elle ne relie jamais un aliment à un symptôme ; aliments déclencheurs =
  « personnels, peu prouvés », dit tel quel.
- `soignant` > `vault` > `web` : une note web qui contredit une note `soignant` le dit dans son
  corps, sans trancher ; l'avis du soignant l'emporte.
- Ne rien écrire hors de `data/savoir/`. Pas dans `catalogue/`, `docs/`, `.claude/`, ni dans un
  message de commit.
- Aucun fait perso dans les requêtes, les réponses ou ce skill ; aucun exemple tiré de `data/`.
- `data/` ne se commite pas ; `pnpm leak-guard` le refuse.
