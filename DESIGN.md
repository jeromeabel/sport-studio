---
name: Sport Studio
description: Studio de sport personnel, séance au téléphone posé au sol.
colors:
  # Sombre (par défaut). Source : app/web/style.css, `:root`.
  terre-fond: "oklch(0.17 0.008 70)"
  terre-surface: "oklch(0.215 0.01 70)"
  terre-surface-pressee: "oklch(0.27 0.012 70)"
  terre-bordure: "oklch(0.38 0.014 70)"
  terre-contour: "oklch(0.58 0.016 70)"
  craie: "oklch(0.96 0.01 80)"
  craie-attenuee: "oklch(0.8 0.016 75)"
  citron: "oklch(0.906 0.145 120)"
  citron-encre: "oklch(0.2 0.01 70)"
  prudence: "oklch(0.82 0.14 75)"
  erreur: "oklch(0.8 0.1 25)"
  repos: "oklch(0.906 0.145 120)"
  # Clair. Source : `:root[data-mode="light"]` (identique au clair automatique).
  papier-fond: "oklch(0.975 0.006 80)"
  papier-surface: "#ffffff"
  papier-surface-pressee: "oklch(0.94 0.008 80)"
  papier-bordure: "oklch(0.86 0.01 75)"
  papier-contour: "oklch(0.58 0.014 70)"
  encre: "oklch(0.2 0.01 70)"
  encre-attenuee: "oklch(0.4 0.014 70)"
  olive: "oklch(0.42 0.1 120)"
  olive-encre: "#ffffff"
  prudence-claire: "oklch(0.47 0.11 75)"
  erreur-claire: "oklch(0.45 0.15 25)"
  repos-clair: "oklch(0.906 0.145 120)"
typography:
  timer:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 700
    lineHeight: 1
  headline:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.375
rounded:
  md: "1rem"
components:
  button-primary:
    backgroundColor: "{colors.citron}"
    textColor: "{colors.citron-encre}"
    rounded: "{rounded.md}"
    height: "48px"
  button-outline:
    backgroundColor: "{colors.terre-fond}"
    textColor: "{colors.craie}"
    rounded: "{rounded.md}"
    height: "48px"
  card-done:
    backgroundColor: "{colors.craie}"
    textColor: "{colors.terre-fond}"
    rounded: "{rounded.md}"
---

# Design System : Sport Studio

## Overview

**Étoile du nord : « Terre »** (direction A, lot 11a).

Des tons de terre chauds, une seule teinte d'accent (citron en sombre, olive en clair), des
encres franches. L'écran de séance se lit téléphone posé au sol, mains occupées : gros
minuteur, une seule action principale, contraste fort. Le studio (ordinateur) reprend les mêmes
jetons avec plus de densité. Cadre produit : `PRODUCT.md`. Raisons et références de chaque choix :
`design/decisions-ux.md`.

Sombre par défaut, clair au choix (`data-mode`) ou selon le système. Aucun autre thème.

**Caractéristiques :**
- Une famille, Atkinson Hyperlegible Next, pour tout.
- Un accent, un seul bouton plein par écran.
- « Fait » par inversion, jamais par une couleur de réussite.
- Plat : profondeur par paliers de surface, pas d'ombre.

## Colors

Neutres chauds (teinte OKLCH 70–80), un accent citron (olive en clair), une prudence orange nettement à part. Les
jetons sont en OKLCH dans `app/web/style.css`, hexadécimal en commentaire ; seul le blanc pur est
admis en hexadécimal. `--color-*: initial` retire la palette Tailwind : seuls les rôles ci-dessous
existent.

### Primary
- **Citron** (sombre, `--accent`, #d4ee7a) / **Olive** (clair, le citron ne se lit pas sur fond
  clair) : anneau du minuteur (`--timer-ring`), anneau de focus (`--ring`), étape en cours de la
  barre de progression, onglet actif. Texte dessus : `--accent-foreground` (≥ 7:1). Voté au lot 20.
- **Bouton plein** (`--primary`, distinct de l'accent depuis le lot 20) : citron à encre sur fond
  sombre, encre à texte clair sur fond clair et sur plaque papier.

### Neutral
- **Fond** (`--background`, #120f0c / #f9f6f2) : fond de page et du lecteur en travail
  (`--state-work`).
- **Surface** (`--surface`, #1c1915 / #ffffff) : cartes, feuilles, dialogues.
- **Surface pressée** (`--surface-2`, #2a2520 / #eeebe5) : état pressé, `muted`, `secondary`,
  préparation au lecteur (`--state-prep`).
- **Bordure** (`--border`, #47413a / #d5d0ca) : séparateurs, décorative seulement (pas un contour
  de contrôle).
- **Contour** (`--border-strong`, #817970 / #807972) : contour des contrôles et champs
  (`--input`), ≥ 3:1 sur les trois surfaces.
- **Texte** (`--foreground`, #f5f1ea / #191511) et **texte atténué** (`--muted-foreground`,
  #c4bcb3 / #4d4740) : ≥ 7:1 sur fond, surface et surface pressée.

### États
- **Repos** (`--state-rest`, #d4ee7a, deux thèmes) : écran de repos citron, encre sombre (`--plate-foreground`) ; aussi l'accent du panneau du lecteur.
- **Prudence** (`--state-caution`, orange, foncé en clair) : étape `caution`, avertissements. ≥ 4,5:1
  en texte ; écart de teinte ≥ 25° avec l'accent.
- **Erreur** (`--destructive`, #f8a49d / #972527) : messages d'erreur, action destructive.
- **Statuts de système** (`--status-error / -warning / -success / -info`, deux thèmes ; sur la plaque,
  `--plate-status-*`) : erreur rouge, avertissement orange, réussite verte, information bleue. Pour
  `StatusCard` et `StatusPill`, rien d'autre.
- **Voile** (`--scrim`, noir à 60 % / 50 %) : derrière dialogues et feuilles.

### Contrastes (test `app/web/style.contrast.test.ts`)
| Paire | Sombre | Clair | Seuil |
| --- | --- | --- | --- |
| Texte / fond, surface, surface pressée | 17,0 / 15,6 / 13,4 | 16,9 / 18,1 / 15,2 | 7 |
| Texte atténué / idem | 10,2 / 9,4 / 8,1 | 8,6 / 9,2 / 7,7 | 7 |
| Texte sur accent | 9,3 | 7,8 | 7 |
| Contour / idem | 4,5 / 4,1 / 3,5 | 4,0 / 4,3 / 3,6 | 3 |
| Bouton plein sur plaque papier (`--plate-action`, encre à texte clair) : texte / fond, fond / plaque | ≥ 4,5 / ≥ 3 | idem | 4,5 / 3 |
| Encre / repos (lecteur) | même citron dans les deux thèmes | idem | 7 |

### Named Rules
**La règle de l'inversion.** « Fait » s'écrit en inversant : marqueur ou carte pleine couleur
texte, contenu couleur fond. Pas de jeton `state-done`.

**La règle des couleurs muettes.** Jamais de vert de réussite ni de rouge d'échec. Une séance
manquée n'existe pas ; l'erreur ne sert qu'aux erreurs de l'appli. Seules exceptions : les messages de
système (`StatusCard`, `StatusPill`) et le halo « Fait » de la carte du jour.

## Typography

**Police unique :** Atkinson Hyperlegible Next Variable (graisse 200–800, sous-ensemble latin,
`@font-face` dans `style.css`), repli `system-ui`. Fraunces retirée, plus de `font-display`.

**Caractère :** lisibilité d'abord ; chiffres et lettres sans ambiguïté (0 barré, 1 à empattement)
pour le minuteur.

### Hierarchy
- **Minuteur** (700, `max(3.5rem, min(22vw, 11dvh))`, 1) : compte à rebours du lecteur, une seule taille.
- **Headline** (700, 1,75rem / 28 px, 1,2) : titre d'écran (`ViewHeader`), nom de l'exercice au lecteur.
- **Title** (600, 1,25rem / 20 px, 1,4) : titre de section, nom de séance.
- **Body** (400, 1rem / 16 px, 1,5) : texte courant, boutons.
- **Label** (400, 0,875rem / 14 px, 1,375) : légendes, compteurs, version.

Trois graisses seulement : 400, 600, 700.

## Layout

Mobile d'abord (captures à 360×640 et 412×915). Une colonne, marges latérales 16 px, une pile
verticale d'actions de pleine largeur. Cibles tactiles ≥ 48 px. Au lecteur, le minuteur et
les commandes sont en bas, à portée ; le haut porte la position, l'image et le nom. La navigation du bas
(`BottomNav`) existe sur les pages de premier niveau et sur la page d'un jour, jamais au lecteur.

## Elevation & Depth

Plat. Aucune ombre : la profondeur vient des paliers fond → surface → surface pressée et du voile
derrière les dialogues.

## Shapes

Un rayon, `--radius` = 1rem (16 px), pour boutons, cartes, cases du jour et feuilles. Contours de
1 px en `--border-strong` sur les contrôles, `--border` pour les séparateurs.

## Rôles

Chaque contrôle a un seul rôle, donc un seul traitement.

| Rôle | Traitement | Emplois |
|---|---|---|
| Lien en ligne | Texte souligné (décalage 4 px), zone ≥ 48 px, jamais de bord | Pied, lien d'une source |
| Lien de liste | Rangée `bg-surface`, rayon 16 px, chevron `›` à droite, toute la rangée tapable | Exercices du catalogue, tests, rangée « Notes », choix d'« Autre séance » |
| Action principale | Bouton plein accent, un par écran | Commencer, Reprendre, Enregistrer, Valider |
| Action secondaire | Bord 1 px `--border-strong`, fond transparent, verbe, jamais souligné, jamais de chevron | Choix de la feuille « Modifier », « Fait » de la fiche, Imprimer |
| Bascule | Inversion (`bg-foreground text-background`) + `aria-pressed` | Fait, Favori, thème (`Segmented`) |
| Information | Texte seul ; secondaire en `--muted-foreground` ; groupes par intertitre (14 px, semi-gras) et filet `--border` ; aucun bord, aucun fond | Fichier actuel, compteurs, version |
| Conteneur | `bg-surface` sans bord ni chevron, seulement s'il porte une action | Carte du jour |

**Règle : chevron = on change d'écran, bord = on agit ici, ni l'un ni l'autre = on lit.**

**Rangées** : à contour (`DayRow`, `PauseLine`) = un élément d'aujourd'hui (› ouvre sa fiche, « Fait »
agit sur place) ; sur surface (`ListLink`, rangées des cartes de Paramètres) = navigation ou geste de
réglage.

Le composant `ListLink` porte le lien de liste. Un réglage oui / non est un interrupteur
(`SwitchRow`, `role="switch"`, « Oui » / « Non » en texte, allumé = inversion `--foreground`,
jamais d'accent ni de vert). Déplier : `ChevronDown`, jamais le chevron droit.

## Components

### Buttons
- **Plein** : fond accent, texte `--accent-foreground`, hauteur ≥ 48 px. **Un seul par écran.** Désactivé : fond transparent, contour `--border-strong`, texte `--muted-foreground`.
- **Contour** : fond transparent, contour `--border-strong` (variante `outline`, un seul rendu partout, lecteur et studio compris), texte `--foreground`.
- **Texte** : ni fond ni contour (Annuler, Fermer, Passer).
- **Rond à icône** : 48 px, 40 px sur la carte du jour ; toujours un nom accessible.
- Ces quatre formes seulement. Bouton plein : 48 px dans une carte, 64 px en pleine largeur avec un texte de 20 px réservé à lui.
- **Pressé** : `--surface-2` ; focus : anneau `--ring` (accent).
- **Champ −/+** (`Stepper`, saisie d'un test) : −, valeur et + sur **une seule ligne, centrés verticalement**, tous à 48 px de haut ; valeur à largeur fixe (les boutons ne bougent pas quand le chiffre change) ; l'unité dans la valeur ou dessous, jamais dans l'alignement. `editable` : la valeur se tape aussi, dans un cadre de même taille (durée d'une activité).
- **ⓘ** : l'icône seule, sans cercle ni contour autour (jamais un cercle dans un cercle) ; cible de 48 px transparente ; au lecteur, à droite de •••.

### Statuts, saisie et mots
- **Statuts** : `StatusCard` (fond pastel de la couleur du statut, icône + titre + texte, `role` alert / status) et `StatusPill` (une ligne, place réservée). Un même état garde le même ton au repos et après un geste. « Fait » reste une inversion ; ni série, ni badge, ni score.
- **Données** (Paramètres → Téléphone, `DataPanel`) : deux rangées, Données [Importer] et Journal [Exporter], date toujours visible (Données : « Version du … », la date des données), état en `StatusPill` : réussite = à jour ; avertissement = à importer ou à exporter ; information = pas de réseau, pas encore vérifié, rien à exporter, en cours ; erreur = fichier absent, dossier illisible, refus. Bouton plein seulement si le geste est utile ; détail d'un refus en `StatusCard` dessous.
- **Étape précédente** : ‹ + « Précédent » au bilan et au départ, « ‹ Préc. » au lecteur. Le retour de page reste le rond de 48 px.
- **Choix d'un niveau** : sélection par contour épais. Le « comment faire » vit sur la fiche du test, pas dans la saisie.
- **Mots** : « Fait » (déclarer), « Pas fait » (défaire), « Passer » / « Passé », « Enregistrer » pour une écriture durable, « Valider » pour un résultat de test, « Autre séance ou activité ». `app/vocabulaire.test.ts` garde les mots écartés.

### Cartes et jours

**Carte du jour** (`DayCard`)
- Même squelette dans tous les états : hauteur (`min-h-54`), plaque papier (`.plate`, identique en sombre et en clair), surtitre « Séance du jour » ou « Activité du jour », titre sur deux lignes au plus, durée, couverture à la même place, une rangée de contrôles en bas. Toute la carte, image comprise, ouvre la fiche.
- **État** : écrit à la place du bouton principal (`cardStatus`). Reste à faire : l'action (« Ouvrir », « Fait », « Reprendre »), pleine ; arrêtée ou en cours, des tirets et « Exercice n sur m » disent où l'on en est. Réglé : icône et mot à l'encre sur un halo flou, sans bord (`.state-halo`), vert tendre pour « Fait » / « Faite » (`--plate-done`), gris pour « Pas aujourd'hui » (rond en pointillé, comme dans la bande de la semaine) et « À mardi ». Ce n'est pas un bouton : le toucher ouvre la fiche comme le reste de la carte, seul le crayon modifie. Prévue à venir : pas de bouton principal.
- **Contrôles** de 40 px : une pilule icône + mot (« Ouvrir », « Reprendre », « Fait » ; pleine), à gauche ; le crayon rond (« Modifier ») et le carnet rond (note, puce si un mot est écrit), à la suite. Chacun à sa largeur : crayon et carnet suivent celle du mot (choix de l'utilisateur, seule exception à « rien ne bouge »).
- **Puce** (`--dot`, `--select-dot` sur une tuile inversée, `--plate-dot` sur le papier ; ≥ 3) : un seul sens, « il y a quelque chose ici » (mot écrit, données à importer, test prévu), une seule couleur, cernée du fond. Jamais pour dire « aujourd'hui » (contour, ou tuile à l'accent dans la bande de la semaine).
- **Arrêtée** : un tiret par exercice, plein pour ceux qui sont faits. **Faite** : confettis d'aquarelle au bord (`CardConfetti`). **Pas faite**, retirée ou décalée : plaque à 60 % (`--card-off`, `.plate-off`), couverture intacte. **Remplacée** : « Remplace » puis le titre barré et atténué.
- **Couverture** : lavis de la famille de la séance (`app/web/lib/covers.ts`, `app/web/assets/covers/`), à l'encre, agrandie et coupée exprès par le bord, ancrée en bas à droite (`cardFrame`). Le texte garde toute la largeur et passe dessus, avec un halo papier. Sans couverture : carte `--surface` avec l'icône de type. Sur la plaque, un bouton plein est à l'encre, texte clair (`--plate-action`) : le citron ne se détache pas du papier.

**Autour de la carte**
- Tête (`DayHead`) : « Aujourd'hui » en petit, date au palier Headline sur une ligne (le mois s'abrège au-delà de 17 caractères), icône ronde Calendrier.
- Bande de la semaine (`WeekStrip`, accueil et page d'un jour) : à la largeur de la carte du jour, tuiles `--surface` de 80 px de haut (écart 2 px), rayon 16 px, numéro sur deux chiffres, jour en trois lettres, marque d'état (`DayDot`). Jour affiché : tuile inversée (`--select`). Aujourd'hui : jour en gras ; affiché, tuile pleine `--accent` (encres `--accent-foreground`) ; sinon contour `--accent` de 2 px. Jamais l'accent contre la tuile inversée (contraste trop faible). Un jour touché remplace la page ; aujourd'hui ramène à l'accueil.
- Rangée (`DayRow`, `PauseLine`) : contour `--border`, rayon 16 px, icône 32 px, titre, détail atténué. Séance à étapes : › ouvre la fiche ; faite, bascule « Fait ». Activité non guidée : bascule « Fait » (`DoneToggle`).
- Repli « En plus, si tu veux · n » : ˅, fermé, son compte sur la ligne.
- Bilan de départ (`DepartCard`) : tant qu'il n'est pas fini, à la place de la carte du jour ; la séance prévue passe en rangée.
- Bandeau « Annuler » (`UndoBanner`, 6 s) : `--surface-2`, contour `--border-strong`, opaque, collé au-dessus de la navigation du bas.
- Navigation du bas (`BottomNav`) : Accueil / Séances / Progrès / Paramètres ; plaque `--surface-2` de rayon 24 px, onglet actif en `--accent`. Puce `--dot` cernée de `--surface-2` sur l'icône Paramètres quand des données attendent, avec un texte pour lecteur d'écran ; rien ne bouge.

**Pages**
- Fiche séance (`SeanceCover`, `FactTiles`) : couverture pleine largeur sur plaque papier, coins bas arrondis, ‹ et « Favori » ronds de 48 px posés dessus ; titre au palier Headline ; tuiles de faits, seulement ceux qui sont connus ; « Imprimer » en bas ; pied collant, « Commencer » plein et « Fait » en contour. Sans couverture : en-tête simple.
- Séances (`/exercices`) : puces de type sur une ligne (choisie : inversée), « Trier » (`OrderMenu`), grille de deux colonnes (`SeanceTile` : couverture, titre, « durée · exos », étoile pour une favorite). Catalogue en groupes repliés par type, « Filtrer » (`BodySheet`), inversé quand un filtre est choisi.
- Fiche d'exercice (`/exercice/:slug`) : la fiche ⓘ (`ExerciseGuide`), la même que dans une séance.
- Autre séance (`/autre`) : une seule liste de rangées, icône, titre, durée.
- Calendrier : programme en tête (`ProgrammeCard`, un segment par semaine, celle en cours marquée, jamais de retard), puis le mois (`MonthGrid`, tuiles `--surface`, ‹ › discrets de 48 px) : tenu = inversé, aujourd'hui = contour, pas ce jour-là = contour tireté, puce = test prévu. Un jour ouvre `CalendarDaySheet`.
- Progrès (`/suivi`) : test de la semaine (`WeekTestRow`), « Tests clés » (`KeyTestTile`, `MiniCurve`), « Tous les tests » en rangées avec une barre d'un segment par niveau, ceux en pause repliés avec leur raison, rangée Notes.
- Fiche d'un test (`TestView`) : résultat actuel en image, paliers (`LevelRow`), « Ce que ça change », historique (dès deux résultats, `ReleveCurve` des cinq derniers : trait `--border-strong`, dernier point en `--foreground` ; la liste dessous se corrige au toucher), un seul bouton plein « Noter ». Ni accent, ni retard, ni série.
- Bilan (`BilanStep`) : un test par écran, un seul bouton plein (« Valider »), « Passer » en texte ; `caution` toujours visible ; tient à 360×640 sans défiler.
- Notes : une carte par jour, repliée sauf la plus récente, « + » rond en haut, puces « Toutes » / « Réponses du coach » s'il y en a. Réponse (`CoachReponse`) : signe du coach, puis bulle `--surface-2` (rayons 4 / 16 / 16 / 16), « Avant ta modification » si la note a changé.
- Fête (`CelebrationOverlay`) : plein écran à la fin d'une séance ou à un nouveau palier ; couverture sur papier, taches d'aquarelle en confettis (`app/domain/confetti.ts`, `confetti-motion.ts`), jamais sur la figure ; « Bravo », une citation un jour sur deux, « Fermer » seul. Un tap ferme. Mouvement réduit : l'image est posée d'emblée.
- Aperçu d'impression : feuille blanche dans les deux thèmes, pour que les postures à l'encre se lisent.

**Pièces communes**
- Carte : `--surface`, rayon 16 px, sans ombre. Carte de rangées : 56 px au moins par rangée, filet `--border` ; chevron atténué quand la rangée change d'écran, valeur atténuée sinon.
- Retour (`BackButton`) : rond de 48 px sur `--surface`, plein seulement posé sur une illustration ; son nom accessible dit la vraie page de retour.
- Titre de section (`@utility section-label`) : petites capitales atténuées. Les surtitres restent en minuscules.
- Vignette (`ExoThumb`) : posture sur plaque papier, sinon carré `--surface-2` avec l'icône du type ; même taille dans une même liste.

### Feuilles et dialogues
- Surface `--surface` sur voile `--scrim` (classe `bg-scrim`).
- Note d'exercice (`NoteSheet`) : si l'exercice a des écarts de forme (`gaps`), « Pas tout à fait la posture ? » et une puce de 48 px par écart, en contour ; choisie, elle est sur surface avec une coche et ses mots sont dans la note. Ouverte depuis la fête, elle passe au-dessus d'elle.
- Actions d'une feuille à saisie (`SheetActions` : note, repère, activité) : une seule rangée, « Annuler » en texte à gauche, l'action pleine à droite.
- Poignée (`SheetHandle`) en tête de toutes les feuilles.

### Icônes (`app/web/lib/seance-icons.ts`)
Lucide, 20 px (liste) ou 24 px (lecteur, accueil), trait 2. **Avec leur libellé**, sauf les contrôles
ronds, qui portent un nom accessible (`aria-label` ou texte `sr-only`) : Calendrier, crayon et carnet de la
carte du jour, « Trier », « Filtrer », « + » de Notes, ‹ et « Favori » de la fiche séance, ••• et ⓘ du lecteur.
Signe du coach (`CoachBadge`), le même partout : `message-square` sur un disque `--accent`.

| Type de séance | Icône |
| --- | --- |
| Renfo | `dumbbell` |
| Mobilité | `rotate-3d` |
| Souplesse | `move-horizontal` |
| Pause bureau | `coffee` |
| Mobilité de chaque jour (`daily`) | `sunrise` |
| Kiné | `hand-heart` |
| Cardio | `heart-pulse` |
| Équilibre | `person-standing` (`footprints` est déjà la marche) |
| Sans type (groupe « Autres ») | `activity` (neutre) |

| Activité libre | Icône |
| --- | --- |
| Karaté | `hand-fist` |
| Vélo | `bike` |
| Marche | `footprints` |
| Footing | `sport-shoe` |

### Postures (images d'exercice)
Décidé au lot 11a, codé au plan 11c :
- À l'encre (lot 14e) : figure en dégradé encre `#191511` → blanc, flèches de mouvement en rouille
  `#c25a1e`, seule couleur de l'image. `pnpm postures:encre` convertit ; les originaux en couleur
  restent dans `data/archives/postures-couleur/` (référence de style pour Gemini).
- PNG à contour sombre, toujours sur la plaque papier (`.plate`, `bg-plate` pour les
  vignettes) : lecteur, fiche d'exercice, listes. Jamais à nu sur le fond sombre.
- Pas de ligne de sol ; les figures sont alignées en bas.
- PNG dans le bundle ; vignette de 64 px dans les listes.

### Lecteur (composant signature)
Deux écrans (lot 20, vote du 2026-12-19), mêmes couleurs dans les deux thèmes :

- **Gabarit fixe** : à l'exercice, mêmes zones et mêmes hauteurs d'un état à l'autre (avec ou sans
  posture, minuteur ou répétitions) ; `pnpm captures --sauts --demo` exige 0 écart. Le repos est un
  autre écran, non suivi par cette mesure. Départ, saisie et test : seuls bouton et chiffre sont
  suivis, entre états d'un même type.
- **Exercice, haut en papier** (`.plate.player-paper`, à fond perdu, lot 28) : frise courte et « Phase ·
  n / N » à gauche, ••• puis ⓘ à droite, côte à côte ; l'image prend toute la place libre (sans posture,
  l'icône du type) et se retourne selon le côté en cours (`side.shown`, `GuideImage`) ; nom collé à
  l'image. Pas de dose sous le nom.
- **Panneau sombre** (`.player-panel`, accent citron) : une pilule par passage en tête (`SetTrack` : faite,
  en cours, à faire ; G / D dans la pilule pour un exercice par côté ; la pilule refaite est entourée ; dix
  passages au plus), puis le côté en toutes lettres, le chiffre centré (`.player-timer`), sa légende
  dessous en minuscules, la barre pleine largeur.
- **Refaire** : le premier passage reste fait, le second est noté « en plus » au journal (`redone`).
- **Se placer** : le temps pour se placer avant une tenue est pris sur la fin du repos, jamais ajouté.
- **Fiche ⓘ** (`ExerciseGuide`, plein écran, met la séance en pause) : encadrés pastel numérotés « Place-toi »
  et « Bouge » avec leurs images, puis « Vérifie ». Elle sert à comprendre le geste : pas de note dedans.
  Exercice en plusieurs gestes : un encadré par geste, avec ses images côte à côte (départ, arrivée).
  La même partout. Puis un encadré en contour : « Pour cette séance », ou « Pour commencer » (dose de départ)
  depuis Séances ; et un repli « Muscles et matériel » (`ExerciseMore` : silhouette, articulations, matériel,
  références), dont le titre ne nomme que ce qu'il contient.
  Ouverte depuis la fiche séance : barre collante « ‹ Préc. · n / N · Suiv. › », à la même place d'un exercice à l'autre.
- **Note** (`PlayerNote`, plein écran) : boutons en haut, champ dessous, jamais cachés par le clavier.
- **Commandes** : « ‹ Préc. » · rond de 72 px · « Suiv. › », sans légende. Rond plein Play / Pause ; pour
  une série à compter, **coche en contour**. Le toucher la remplit un court instant (`checkMs`), puis
  la série compte et l'écran enchaîne (repos, ou
  exercice suivant après la dernière) ; « Suiv. » passe l'exercice, noté « passé » ; un exercice fini
  le reste, même refait.
- **Repos** (`.player-rest`) : tout l'écran citron, sans image ni barre ; « Repos », chiffre géant,
  « Ensuite » et la suite en texte ; « −15 s », « +15 s » et « Passer » (le repos). ••• et ⓘ à la même place.
- **Prudence** : bandeau juste au-dessus du panneau, à la place de la 2e ligne du nom (une ligne au repos), toujours visible, jamais rogné.
  Bandeau « Passé » en surimpression, il ne pousse rien.
- **Échelle de douleur** (`PainScale`, partout) : barre en cinq zones aux mots de la HAS, à toucher ou à
  glisser ; le chiffre est dans le curseur, le mot en tête (« Douleur modérée 5 »), « Retirer » à droite.
  Les cinq mots sous la barre sont à 13 px, seule exception aux 14 px.
- **Bilan** (`BilanStep`) : même gabarit, plaque 18dvh (une icône : la place va à la réponse, qui tient à 360×640), zone de réponse à hauteur fixe, chrono dans la zone chiffre.
- **Chrono d'un test** (lot 20, `ChronoMeasure`) : 5 s pour se mettre en place, le temps monte, toucher
  n'importe où l'arrête, puis − / + corrigent avant de valider. En pause sous une feuille ouverte.
- **Test par côté** (lot 20, `SidesInput`) : une rangée par niveau, ronds G et D à droite ; rien de
  choisi d'avance ; le niveau retenu est celui du côté le moins facile, dit sous les rangées. Jamais
  de commentaire sur l'écart entre les deux côtés.
- **Tours** (lot 20) : deux affichages au choix dans Paramètres, la liste du tour (`RoundList`) ou
  l'image de l'exercice ; mêmes commandes (`PlayerNav`).

### Sons (lot 15, `app/web/lib/sounds.ts`)
Synthétisés, jamais un bip : petit coup (3 · 2 · 1), deux notes qui montent (départ), deux qui se
posent (fin d'une tenue ou d'un repos), une note (case cochée), un accord (fin de séance). Les mêmes
mélodies dans trois sonorités : « Bois » (marimba, par défaut), « Cloche », « Doux » (une octave plus
bas, sans attaque). « Sonorité » se règle sous « Son » et se fait entendre au choix ; « Son » coupe
tout.

### Mouvement
- Durée : `--duration-state` 200 ms (pression, changement d'état) ; les feuilles gardent la durée
  de leur composant.
- Courbe : `--ease-state` = `cubic-bezier(0.16, 1, 0.3, 1)` ; la barre du minuteur avance en
  linéaire.
- `prefers-reduced-motion: reduce` : transitions et animations coupées.
- Pas de View Transitions (écartées du lot 11).

## Studio (ordinateur)

Mêmes jetons que le téléphone, plus dense. Rubriques : Profil, Objectifs, Plan, Calendrier, Séances,
Exercices. **Pages entières** : on lit d'abord, on touche pour modifier, un seul volet s'ouvre à droite.
L'enregistrement est seul, avec « Annuler » ; Profil seulement : « Enregistrer » / « Annuler ».

**Trois colonnes** (liste, ce qu'on modifie, ce qu'on peut ajouter) seulement pour « Tous les réglages › »
et les autres éditeurs : largeurs glissées et gardées, colonnes repliables, le centre garde sa largeur
minimale. À droite, trois onglets (travail, Références, Claude).

Cibles de 36 px au moins. La dose est un texte, ses − / + s'ouvrent dessus, dans une largeur réservée ;
le reste est dans un menu « … ». Rien ne bouge quand un état change
(`pnpm captures --sauts --demo --studio`) : la place d'un message ou d'un bouton est réservée. Une seule
rangée choisie à la fois, jamais d'ouverture au survol. Ce qui sert rarement est replié, avec son compte ou
son résumé sur la ligne. Mots de tous les jours, jamais un nom de champ. Textes serrés à 15, 13 et 11 px,
au studio seulement.

## Règles de navigation

Un signe garde le même sens partout ; `app/web/signs.test.ts` le vérifie (hors `studio/` et `print/`).

| Signe | Sens |
| ----- | ---- |
| **›** à droite d'une rangée ou d'une carte | ouvre une **nouvelle page** |
| **˅** à droite (devient ˄ ouvert, rotation 180°) | **déplie sur place** |
| **aucun signe** | ouvre une **feuille en bas** (aperçu, action rapide) |
| **‹** rond 48 px en haut à gauche | **retour** ; seulement sur les pages sans navigation du bas |

Le geste retour d'Android marche partout, en plus de ‹ (la PWA installée n'a pas de barre de
navigateur). Pas de flèche → : le › des boutons ronds d'ouverture est un chevron. Les flèches de
défilement (« Suiv. », semaine ou mois suivant) ne sont pas des pages : elles sont listées dans
`PAGERS` de la garde.

Aucune page de jour n'a ‹ : on navigue par la bande de la semaine, le Calendrier (rond 48 px à droite
de la tête) et le retour d'Android. `DayHead` est identique sur l'accueil et sur un autre jour
(`pnpm captures --sauts --demo` mesure la tête entre `/` et `/jour/<lendemain de la date démo>` : 0 écart).

### En-têtes

- **Pages de premier niveau** (Accueil, Séances, Progrès, Paramètres) : grand titre à gauche, au
  plus une icône d'action à droite. Accueil : `DayHead` (« Aujourd'hui » + date) + icône Calendrier.
- **Pages de détail** : barre compacte de 56 px — ‹ à gauche, titre **aligné à gauche juste après ‹**
  (palier Title, 20 px, une ligne, coupé par « … »), au plus une action à droite (icône 48 px).
  Titre à gauche et non centré : convention Android (barre d'appli Material), et les titres longs
  (« Pompes mains sur une chaise ») se coupent mal centrés.
- **Page d'un jour** : même tête que l'accueil (« Hier » / « Demain » / jour + date, icône Calendrier
  à droite), **sans ‹** : on passe d'un jour à l'autre par la bande de la semaine, par le Calendrier
  ou par le retour d'Android. Aucun décalage en passant de l'accueil à un jour.
- `ViewHeader` porte les deux formes (`root` = grand titre ; sinon barre compacte).

## Do's and Don'ts

### Do:
- **Do** passer par les jetons de rôle (`bg-surface`, `text-muted-foreground`, `bg-scrim`), jamais
  une couleur littérale.
- **Do** garder un seul bouton plein par écran.
- **Do** marquer « fait » par inversion.
- **Do** accompagner chaque icône de son libellé ; un contrôle rond porte un nom accessible.
- **Do** vérifier tout nouveau jeton dans `style.contrast.test.ts` (texte ≥ 7:1, contour ≥ 3:1).

### Don't:
- **Don't** utiliser du vert pour la réussite ni du rouge pour l'échec ou le manqué (exceptions :
  messages de système, halo « Fait » de la carte du jour).
- **Don't** ajouter une ombre, un dégradé ou une deuxième famille de police.
- **Don't** réintroduire la palette Tailwind (`red-500`, `black/60`…).
- **Don't** afficher de popup pendant un minuteur.
