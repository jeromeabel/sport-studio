---
name: import-vault
description: Copier les notes sport utiles du vault secondbrain vers data/profil/ et data/savoir/, en gardant le lien vers la note d'origine. Utiliser pour « importe mes notes sport », « reprends le vault », avant le premier usage du skill coach.
---

# import-vault

Copie (jamais ne déplace) des notes sport du vault `secondbrain` vers `data/`. Ce skill décrit une
méthode : il ne contient aucun fait du profil. Tout ce qu'il copie reste dans `data/` (gitignoré,
jamais commité, jamais envoyé à un service tiers).

## Déroulé

1. **Source.** Lire `vaultDir` dans `studio.config.json`. Absent : demander le chemin du vault, ne
   rien deviner, ne pas l'écrire dans la config sans accord.
2. **Candidates.** Parcourir le vault en lecture seule, repérer les notes sport (nom `Sport - …`
   ou contenu clairement sportif). Pour chacune, proposer une destination :
   - `data/profil/objectifs.md`, `data/profil/historique-medical.md`,
     `data/profil/avis-soignants.md`, `data/profil/points-faibles.md` (Markdown libre) ;
   - `data/savoir/sport/<sujet>.md`, `data/savoir/medical/<sujet>.md` ou
     `data/savoir/nutrition/<sujet>.md` (une note par sujet).
   Une note qui mélange plusieurs destinations : proposer de la scinder, section par section.
3. **Accord.** Montrer le tableau « note du vault → destination » et **attendre l'accord**, ligne
   par ligne si besoin. Rien n'est écrit avant.
4. **Copie.** Écrire dans `data/` ; ne jamais modifier ni supprimer la note du vault.
   - Notes de savoir : frontmatter exact, sans commentaire YAML :

     ```yaml
     ---
     origine: vault
     source: "[[Nom de la note du vault]]"
     date: 2026-12-07
     confiance: moyenne
     concerne: [planche]
     ---
     ```

     `date` = jour de l'import (`AAAA-MM-JJ`), `confiance` = `haute` | `moyenne` | `basse`
     (demander si le doute existe), `concerne` = slugs d'exercices ou sujets visés.
   - **Avis de soignant** : copiés tels quels, une section datée par avis, jamais reformulés ni
     résumés ni complétés. Date absente de la note : la demander.
   - Une note déjà importée (même `source` dans `data/savoir/`, ou section déjà présente dans
     `data/profil/`) n'est **pas réécrite** sans accord explicite : montrer la différence, demander.
5. **Contrôle.** Finir par `pnpm coach:check` (valide le savoir et les propositions). Corriger
   jusqu'à `0 erreur(s)`.

## Garde-fous

- Aucun diagnostic, aucune hypothèse sur une cause, aucun conseil de traitement ajouté à la copie.
- Ne rien écrire hors de `data/profil/` et `data/savoir/`. Pas dans `catalogue/`, `docs/`,
  `.claude/`, ni dans un message de commit.
- Ne jamais citer le contenu du profil dans une réponse plus que nécessaire : lister les notes et
  leur destination, pas leur contenu.
- `data/` ne se commite pas ; `pnpm leak-guard` le refuse.
