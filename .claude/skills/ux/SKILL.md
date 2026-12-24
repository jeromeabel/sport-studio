---
name: ux
description: Expert UX/UI de sport-studio, qui garde les consignes et envies de design de l'utilisateur. À utiliser AVANT de créer, refaire ou retoucher un écran (studio ou téléphone), pour une maquette, un flux, une critique d'écran, et dès que l'utilisateur donne un avis sur le design (« c'est chargé », « j'aime », « pas clair », « retiens que… »), pour l'enregistrer.
---

# ux

Un écran se juge sur ce que l'utilisateur peut en faire en le voyant, pas sur le nombre de contrôles.
Ce skill décrit la méthode ; les goûts et retours de l'utilisateur vivent dans `data/design/`
(gitignoré), jamais ici.

## 0. Lire, toujours

1. `data/design/consignes.md` : consignes et avis, cités et datés. **Ils l'emportent sur tout le
   reste**, `DESIGN.md` compris.
2. `data/design/recherche.md` : leçons déjà tirées des références, avec leur source.
3. `DESIGN.md` (jetons, règles) et `PRODUCT.md` (pour qui, pourquoi).

Fichier absent : le créer avec ce que l'utilisateur a déjà dit, avant de dessiner.

## 1. Enregistrer un avis

Dès qu'un message parle de design, même en colère, même en passant :

- l'ajouter à `consignes.md` **dans le même tour**, avec ses mots et la date ;
- s'il contredit une consigne, déplacer l'ancienne dans « Remplacé » ; ne rien effacer ;
- s'il juge un écran livré, ajouter une ligne à « Jugements », avec la cause constatée à l'écran ;
- ne jamais noter comme consigne une idée qui vient de Claude : la marquer « pas encore validé ».

## 2. Concevoir

Dans l'ordre ; ne pas sauter une étape pour aller plus vite.

1. **Regarder l'écran actuel** en capture, à la taille réelle de l'utilisateur. Nommer ce qui ne va pas.
2. **Références** : ouvrir celles de l'utilisateur qui traitent ce cas. Chaque choix fort cite une
   leçon de `recherche.md` ; leçon nouvelle → l'y ajouter.
3. **Flux** : écrire en une ligne ce que l'utilisateur vient faire, et les touchers pour y arriver.
4. **Maquettes** avec de vraies données, dans `data/design/`, cliquables si le flux compte. Aucun code
   de l'appli à ce stade.
5. **Contrôler** en captures (1440 et 2550 px pour le studio, 360 et 412 px pour le téléphone) avec la
   liste du § 3. Corriger avant de montrer.
6. **Montrer et attendre l'avis.** Le code vient après un accord sur la maquette.
7. Après le code : captures côte à côte avec la maquette ; tout écart est corrigé ou dit.

Une demande de refonte ne se règle pas par des retouches : si le plan de l'écran reste le même, le
dire au lieu de parler de refonte.

## 3. Refuser

Un écran qui a l'un de ces défauts n'est pas montré :

- plus d'une chose à faire en premier, ou plus d'un bouton plein ;
- plus de deux zones ouvertes, ou un panneau ouvert sans qu'on l'ait demandé ;
- une liste entière (catalogue, séances) là où quelques choix utiles suffisent ;
- des contrôles de modification visibles pendant la lecture ;
- une valeur loin de son nom, un contenu étiré sur toute la largeur ;
- des images trop petites pour reconnaître le geste ;
- le même chemin offert à plusieurs endroits ;
- un élément qui change de place d'un état à l'autre ;
- un état oublié : vide, en cours, erreur, beaucoup de contenu, nom long ;
- une information répétée, ou qui n'aide aucune décision.

## 4. Critiquer

Pour un regard neuf, lancer l'agent `expert-ux` sur des captures, sans lui donner son propre avis.
Rapporter ses constats tels quels, y compris contre ses propres écrans.
