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
  prudence: "oklch(0.88 0.15 100)"
  erreur: "oklch(0.8 0.1 25)"
  repos: "oklch(0.25 0.03 200)"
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
  prudence-claire: "oklch(0.45 0.09 95)"
  erreur-claire: "oklch(0.45 0.15 25)"
  repos-clair: "oklch(0.93 0.03 200)"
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

Neutres chauds (teinte OKLCH 70–80), un accent orangé, une prudence jaune nettement à part. Les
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
- **Voile** (`--scrim`, noir à 60 % / 50 %) : derrière dialogues et feuilles.

### Contrastes (test `app/web/style.contrast.test.ts`)
| Paire | Sombre | Clair | Seuil |
| --- | --- | --- | --- |
| Texte / fond, surface, surface pressée | 17,0 / 15,6 / 13,4 | 16,9 / 18,1 / 15,2 | 7 |
| Texte atténué / idem | 10,2 / 9,4 / 8,1 | 8,6 / 9,2 / 7,7 | 7 |
| Texte sur accent | 9,3 | 7,8 | 7 |
| Contour / idem | 4,5 / 4,1 / 3,5 | 4,0 / 4,3 / 3,6 | 3 |
| Bouton plein sur plaque papier (`--plate-action`, encre à texte clair) : texte / fond, fond / plaque | ≥ 4,5 / ≥ 3 | idem | 4,5 / 3 |
| Texte / repos (lecteur) | 14,1 | 14,9 | 12 |
| Texte atténué / repos | 8,5 | 7,6 | 7 |

### Named Rules
**La règle de l'inversion.** « Fait » s'écrit en inversant : marqueur ou carte pleine couleur
texte, contenu couleur fond. Pas de jeton `state-done`.

**La règle des couleurs muettes.** Jamais de vert de réussite ni de rouge d'échec. Une séance
manquée n'existe pas ; l'erreur ne sert qu'aux erreurs de l'appli.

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
l'action principale sont en bas, à portée ; le haut porte l'étape et la dose. La navigation du bas
(`BottomNav`) n'existe que sur les pages de premier niveau, jamais au lecteur.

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
| Lien en ligne | Texte souligné (décalage 4 px), zone ≥ 48 px, jamais de bord | Retour, pied, séance citée dans Programme |
| Lien de liste | Rangée `bg-surface`, rayon 16 px, chevron `›` à droite, toute la rangée tapable | Séances, menu Paramètres, rangée « Programme », test de la semaine, choix d'« Autre chose » qui naviguent |
| Action principale | Bouton plein accent, un par écran | Commencer, Reprendre, C'est fait, Importer |
| Action secondaire | Bord 1 px `--border-strong`, fond transparent, verbe, jamais souligné, jamais de chevron | Modifier, choix de la feuille « Modifier », Fait, Ajouter une note, Exporter, Imprimer |
| Bascule | Inversion (`bg-foreground text-background`) + `aria-pressed` | Fait, Favori, thème, minuteur (`Segmented`) |
| Information | Texte seul ; secondaire en `--muted-foreground` ; groupes par intertitre (14 px, semi-gras) et filet `--border` ; aucun bord, aucun fond | Fichier actuel, compteurs, version |
| Conteneur | `bg-surface` sans bord ni chevron, seulement s'il porte une action | Carte du jour |

**Règle : chevron = on change d'écran, bord = on agit ici, ni l'un ni l'autre = on lit.**

**Rangées** : à contour (`DayRow`, `PauseLine`) = un élément d'aujourd'hui sur lequel on agit sur
place (▶, « Fait ») ; sur surface (`ListLink`, rangées des cartes de Paramètres et de Données) =
navigation ou geste de réglage. Une liste en lecture (« À venir », « Fait » du calendrier) n'a ni
contour ni surface.

Le composant `ListLink` porte le lien de liste. Un réglage oui / non est un interrupteur
(`SwitchRow`, `role="switch"`, « Oui » / « Non » en texte, allumé = inversion `--foreground`,
jamais d'accent ni de vert). Déplier (règles du Programme) : `ChevronDown`, jamais le
chevron droit.

## Components

### Buttons
- **Plein** : fond accent, texte `--accent-foreground`, hauteur ≥ 48 px. **Un seul par écran.** Désactivé : fond transparent, contour `--border-strong`, texte `--muted-foreground`.
- **Contour** : fond transparent, contour `--border-strong` (variante `outline`, un seul rendu partout, lecteur et studio compris), texte `--foreground`.
- **Discret** : surface pressée, sans contour (Fermer, Annuler dans une feuille).
- **Pressé** : `--surface-2` ; focus : anneau `--ring` (accent).
- **Champ −/+** (`Stepper`, saisie d'un test) : −, valeur et + sur **une seule ligne, centrés verticalement**, tous à 48 px de haut ; valeur à largeur fixe (les boutons ne bougent pas quand le chiffre change) ; l'unité dans la valeur ou dessous, jamais dans l'alignement.
- **ⓘ** : l'icône seule, sans cercle ni contour autour (jamais un cercle dans un cercle) ; cible de 48 px transparente ; au lecteur, à droite de •••.

### Règles votées (lot 19b, 2026-12-16)

Votées par l'utilisateur ; le code les applique en 19c à 19f. Là où elles diffèrent du texte plus haut, **elles l'emportent** (le texte ancien est mis à jour avec le code).

- **Boutons** : quatre formes — plein (un seul par écran), contour, texte, rond à icône. « Discret » (surface pressée) disparaît : ses emplois passent en texte (« Ajuster », « Fermer », « Annuler »).
- **Étape précédente** (lecteur, bilan, départ) : `‹` + « Précédent » partout, même sous 400 px. Retour de page : rond 48 px, inchangé.
- **Statuts** : carte à bord gauche épais, icône + titre + texte, **couleurs standard** : erreur rouge, avertissement orange, réussite vert, information bleu. Cela **remplace** « jamais de vert de réussite ni de rouge d'échec » pour les statuts de système (import, saisie, avertissement) ; « fait » reste une inversion, et ni série, ni badge, ni score. Jetons à ajouter (deux thèmes) et à vérifier dans `style.contrast.test.ts`. Aucune teinte de statut n'est reprise par l'accent.
- **Formulaire de départ** : vignettes en grille de 2, images de posture plus grandes ; bouton d'information / dépliant pour la description complète de la posture ; sélection par contour épais. Le « comment faire » vit sur le test, pas sur la saisie.
- **Saisie de test** (feuille) : date sous le titre, actions en bas sur une rangée (`SheetActions`) ; disposition des notes et des boutons à revoir (le « comment faire » sort de la feuille).
- **Lecteur** : zones fixes d'un état à l'autre (avec ou sans posture, minuteur ou répétitions) ; **refait d'après les maquettes Figma** (nœuds 190-7905 et 192-8326 du fichier Sport-Studio) ; ⓘ posé sur l'icône / l'image ; un seul « Pause » (aujourd'hui il y en a deux) ; **plus de contrainte de lecture à 2 m** — les chiffres n'ont pas à être aussi grands (remplace « lisible à 2 m », « jamais sous 6rem », « sans posture, pas de plaque vide » et « la posture cède la première »). Aucune consigne sous le nom : tout sous ⓘ, ou consignes déplacées (à fixer au plan 19d).
- **Test (bilan)** : couverture pleine largeur en tête, hauteur la plus efficace à mesurer.
- **Carte d'exercice haute** : l'image garde sa taille, centrée verticalement.
- **Données** : pastilles d'état sur chaque ligne. **Carte du jour arrêtée** : plaque teintée « en pause ». **Autre chose** : grille de 3 colonnes, durée en petit, même tuile que Séances. **Programme** : carte à segments par semaine (lot 21), semaine en cours entourée. **Fin de séance** : carte postale, citation à redessiner (bloc distinct, contour crème fin), pas de bouton « Note » (la note reste à la carte du jour). **Fiche d'exercice** : silhouette puis une seule liste ; toutes les informations dans les légendes de la silhouette, une couleur pour le muscle, une autre pour l'articulation, principal souligné ou entouré.
- **Mots** : « Passer » / « Passé », « Fait », « Autre chose », « Enregistrer » pour une écriture durable, « Valider » pour un chiffre de test, « Pas fait » pour défaire un « Fait », « Passer » remplace « Jamais essayé » au départ, titre de feuille « Modifier la séance » sans nom de séance.

- **Mise en œuvre 19e** : statuts = jetons `--status-error / -warning / -success / -info` (deux thèmes, contrastes testés) et `StatusCard` (fond pastel de la couleur du statut depuis le lot 20, icône + titre + texte, `role` alert / status) ; Données (lot 26) : deux rangées, Données [Importer] et Journal [Exporter], date toujours visible et réponse ou état au repos en `StatusPill` à une place réservée, jamais une couleur ou une icône à part (réussite = à jour ; avertissement = à importer ou à exporter ; information = pas encore vérifié, rien à exporter, en cours ; erreur = fichier absent, dossier illisible, refus), un même état garde le même ton au repos et après un geste ; plein seulement si le geste est utile ; détail d'un refus en `StatusCard` sous la carte. Carte du jour arrêtée (lot 20) : même papier que les autres, un tiret par exercice, plein pour ceux faits (`plate-pause` retiré). Carte faite : confettis d'aquarelle au bord (`CardConfetti`). Fin de séance : citation en `blockquote` à contour fin, deux faits au plus, « Fermer » seul. Autre chose : grille de 3 tuiles. Programme : `programGrid`, « Semaine par semaine », semaine en cours en contour épais, jamais de marque de retard. Fiche d'exercice : silhouette des muscles avant la liste unique, articulations en pastilles `--joint`. Carte d'exercice : vignette centrée à la verticale.

### Cartes et jours
- Carte : `--surface`, rayon 16 px, sans ombre.
- États de la carte du jour (lot 14e) : prévue, arrêtée, faite, retirée et décalée ont le même squelette — même hauteur (`min-h-54`), plaque papier, surtitre, titre, une ligne de faits (« 8 min · matelas », « Exercice 2 sur 5 », « 22 min »), même couverture à la même place, une seule rangée d'actions de 48 px en bas (un bouton nommé, puis ⇄ « Modifier la séance » ; aussi sur une séance arrêtée). L'état s'écrit en toutes lettres dans une étiquette sur la ligne du surtitre (`cardStatus` : « Faite » inversée avec coche, « Arrêtée », « Pas aujourd'hui », « Reportée », « Pas notée » à contour) ; ni vert, ni rouge. Note : icône carnet ronde de 48 px en haut à droite, avec un point d'accent quand une note existe ; son texte se lit dans la feuille. Élément remplacé : « Remplace » puis son titre barré et atténué, sur sa propre ligne. Retirée ou décalée : titre et couverture atténués, « Modifier » en contour pour seule action (lot 14f).
- **Carte du jour (2026-12-21, l'emporte sur les deux lignes précédentes et sur les lignes « Carte retirée » et « Lot 20 » pour la carte)** : l'état est une pilule à côté du surtitre, icône + mot, 24 px, contour 1 px (`cardStatus`, ton `done | stopped | running | open`). **Exception aux statuts** : seule cette pilule prend la couleur d'un statut, en contour et texte (Faite ✓ `--status-success`, Arrêtée ❚❚ `--status-warning`, En cours ▶ `--status-info` ; sur la plaque, jetons `--plate-status-*`, contraste ≥ 4,5) ; Pas notée, Pas aujourd'hui, À mardi : contour neutre sans icône ; prévue et à venir : pas de pilule. Carte pas faite (jour passé, retirée, décalée) : plaque à 60 % de papier dans le fond (`--card-off`, classe `.plate-off`), couverture intacte, ni pointillés ni gris ; ses boutons restent sur le papier plein (`bg-plate-paper`). Faite : confettis, pas de bouton principal. Une seule rangée en bas, la même dans tous les états : pilule de 40 px avec icône puis mot (« › Ouvrir », « ▶ Reprendre », « ○ Fait », « ↶ Remettre ») — seule « Reprendre » est pleine —, puis crayon rond de 40 px (« Modifier »), puis carnet rond de 40 px (note, point d'accent s'il y en a une). Plus rien en haut à droite.
- Carte du jour illustrée (lot 14a) : couverture au lavis de la famille de la séance (`app/web/lib/covers.ts`, `app/web/assets/covers/`) à droite, toujours à l'encre sur plaque papier (classe `.plate`, jetons `--plate*`, identiques en sombre et en clair) ; surtitre « Séance du jour » ou « Activité du jour », titre, « durée · matériel », bouton plein avec icône. Sans couverture : carte `--surface` avec l'icône de type. Sur la plaque, le bouton plein est à l'encre, texte clair (`--plate-action`, `--plate-action-foreground`) : le citron ne se détache pas du papier. La couverture est agrandie et coupée exprès par le bord de la carte, ancrée en bas à droite, avec un cadrage par famille repris de la maquette (`cardFrame`) ; les boutons, opaques, passent dessus. Le texte aussi (lot 14f) : il garde toute la largeur de la carte, il ne revient pas à la ligne à cause de l'image ; un halo papier détache les lettres du dessin et les petites lignes sont à l'encre pleine. Le titre passe au palier Headline s'il tient sur une ligne (9 caractères au plus), sinon au palier inférieur ; le chevron tient au dernier mot.
- Bande de la semaine (`WeekStrip`, accueil et page d'un jour) : à la largeur de la carte du jour, tuiles `--surface` de 80 px de haut (écart 2 px ; 45 px de large à 360 px, 48 px dès 380 px environ), rayon 16 px, numéro sur deux chiffres, jour en trois lettres, marque d'état (`DayDot`). Jour affiché : tuile inversée (`--select`). Aujourd'hui : jour en gras et point de 6 px posé dans l'arrondi, à 4 px du haut et 10 px du bord droit (`--plate-action`, le même sur la tuile inversée) ; les textes gardent leur encre, la couleur ne marque qu'une chose. Un jour touché remplace la page ; aujourd'hui ramène à l'accueil.
- Carte retirée ou décalée : titre en `--muted-foreground`, sans barre ; couverture estompée.
- Toute la carte du jour, image comprise, ouvre la fiche de la séance (zone du titre étendue à la carte), dans tous les états ; la fiche d'un jour noté porte une rangée vers le détail de ce qui a été fait. Un seul contrôle « Modifier » (lot 14b) : bouton ⇄ de 48 px à côté du bouton plein (nom accessible « Modifier la séance »), bouton à contour « Modifier » libellé sur un jour à venir ; il ouvre la feuille `ModifySheet` (« Reporter à demain », « Changer de séance », « Pas aujourd'hui », ou « Remettre aujourd'hui » et « Marquer non faite » selon l'état, `modifyChoices`), aucun choix plein. « Commencer » ouvre la fiche de la séance ; la séance part de la fiche.
- Rangée (`DayRow`, `PauseLine`) sous la carte, sections « Aussi au programme » et « Petits plus » : contour `--border`, rayon 16 px, icône 32 px, titre sur deux lignes au plus, ligne de détail atténuée (« 10 min », « 5 min · 2 aujourd'hui »), titre sur une ligne à 360 px. Séance avec étapes, aujourd'hui : ▶ à droite, toute la rangée ouvre la fiche (« Commencer » plein, « Déjà fait » en contour, bandeau « Annuler » `UndoBanner` 6 s à l'accueil) ; une fois faite, bascule « Fait » (retap pour défaire). Activité non guidée ou séance sans étape : bascule « Fait » (`DoneToggle`).
- En-tête de l'accueil : « Aujourd'hui » en petit, date au palier Headline sans soulignement (toujours sur une ligne : au-delà de 17 caractères le mois s'abrège, « Mercredi 30 sept. » ; même règle à la page d'un jour). L'icône ronde Calendrier est de retour dans `DayHead` (lot 21) : elle ouvre `/calendrier`.
- Navigation du bas (`BottomNav`, lots 17a, 20) : Accueil / Séances / Progrès / Paramètres, sur les seules pages de premier niveau (`/`, `/exercices`, `/suivi`, `/parametres`), jamais sur un écran immersif ; plaque `--surface-2` de rayon 24 px, onglet actif en `--accent`. « Programme » se rejoint depuis la rangée de Progrès.
- Type `bureau` libellé « Pause », icône `Coffee` ; mobilité = `Rotate3d`, mobilité de chaque jour = `Sunrise` ; séance sans type = point vide.

- Fiche séance (lot 14b, `SeanceCover`, `FactTiles`) : couverture pleine largeur sur plaque papier, coins bas arrondis ; contrôles ronds de 48 px (`bg-foreground` sur la plaque) : retour, « Imprimer », « Favori » (étoile pleine une fois choisi), nom accessible en `sr-only` ; titre au palier Headline ; trois tuiles `--surface` (durée, exercices, matériel), seulement celles qui sont connues ; bouton plein « Commencer » collant. Séance sans couverture : en-tête simple (`ViewHeader`, « Imprimer » et « Favori » en contour). « Ajuster » n'apparaît que si le réglage « Ajuster les doses sur le téléphone » est coché.
- Page « Exercices » (lots 14b, 15) : rangée « Programme » compacte en lien de liste sur `--surface-2` (plus visible que les cadres), grille des séances sur deux colonnes (`SeanceTile` : couverture sur plaque dans un cadre `--surface`, titre, « durée · exos », étoile d'accent pour une favorite, favorites d'abord), puces de type à contour sur plusieurs lignes (choisie : inversée), puis le catalogue en groupes repliés par type ; un exercice ouvre sa fiche en lecture seule (`/exercice/:slug`). Plus de rangée « Suivi » : le calendrier s'ouvre par son bouton.

- Retour (lot 14d, `BackButton`) : un seul bouton, partout — rond de 48 px, chevron, sur `--surface` dans un en-tête simple (il ne dispute pas le regard au titre ni au bouton plein), plein (`bg-foreground`) seulement posé sur une illustration, libellé en `sr-only` (il nomme la vraie page de retour).
- Bouton plein : 48 px sur la plaque d'une carte (comme le carré d'icône voisin), 64 px en pleine largeur ; texte 20 px réservé à lui, les autres boutons en 16 px demi-gras.
- Titre de section (`@utility section-label`) : petites capitales atténuées — phases, « Aussi au programme », « Petits plus », sections du calendrier et du programme, groupes des paramètres, libellés des tuiles de faits. Les surtitres (« Aujourd'hui », « Séance du jour ») restent en minuscules.
- Vignette d'exercice (`ExoThumb`) : posture sur plaque papier, sinon carré `--surface-2` avec l'icône du type ; même taille dans une même liste.
- Carte de rangées (paramètres, programme, détail d'une entrée) : `--surface`, rayon 16 px, rangées de 56 px au moins séparées par un filet `--border` ; chevron atténué quand la rangée change d'écran, valeur atténuée à droite sinon.
- Progrès (`/suivi`, lots 14d, 17a, 20 ; ex-Suivi) : une page ; deux tuiles (`ProgressTile`) : Programme (« 1 / 4 semaines », barre) et Tests (celui de la semaine, tuile papier) ; titre du mois à gauche, « n jours tenus » en atténué dessous (tous, sans « sur »), ‹ › à droite en boutons d'icône discrets (`ghost`) de 48 px ; grille à la largeur des cartes, en tuiles `--surface`, jours hors du mois atténués ; rangée Notes en pied. Pas de légende, plus de listes « À venir » / « Fait ».
- Lot 20 (revue d'écrans) : la carte du jour s'ouvre par une flèche, sans bouton plein pour une séance prévue ; « Ajouter » (une séance ou une activité en plus) sous les rangées ; la bande de la semaine suit le doigt puis glisse (280 ms), sous une ligne fixe de 48 px : ‹ ›, dates de la semaine et « Cette semaine », « Semaine prochaine »… ; tuiles toujours de 80 px, feuilleter ne déplace rien ; l'onglet Accueil ramène à la semaine en cours. Tant qu'il n'est pas fini, le **bilan de départ** (`DepartCard`) prend la place de la carte du jour et la séance prévue passe en rangée ; une séance déjà faite, commencée ou modifiée garde sa carte, et le bilan est alors en rangée. « Imprimer » est en bas de la fiche séance. Menu du lecteur sans Son ni Vibration. Programme : grille d'abord. Séances : filtres sur une ligne. Détail d'une entrée au format de la fiche séance. Données : dates de chaque échange, pastilles pastel.
- Bilan (lot 17b, `BilanStep`) : un test par écran, titre = la question, niveaux en lignes ou chiffre / chrono / mesure, un seul bouton plein (« Valider »), « Passer » en texte sans bandeau « Annuler » ; l'avertissement `caution` reste visible ; tient à 360×640 sans défiler. Réponse du coach sous une note (`CoachReponse`, lot 20) : le signe du coach, puis une bulle `--surface-2` (rayons 4 / 16 / 16 / 16), texte atténué « Avant ta modification » si la note a changé.
- Notes (`/suivi/notes`, lot 20) : une carte par jour, repliée sauf la plus récente (aperçu sur une ligne, signe du coach s'il a répondu) ; « + » rond en haut pour la note d'aujourd'hui ; puces « Toutes » / « Réponses du coach » s'il y a une réponse. La page d'un jour dit seulement « Le coach a répondu », sous la carte, et ouvre Notes sur ce jour.
- Séances (lot 20) : bouton rond « Trier » (`OrderMenu` : Programme, Alphabétique, Récentes ; choix retenu, favorites toujours devant ; en « Récentes » la date remplace la durée). Catalogue : bouton rond « Filtrer » (`BodySheet` : Haut, Ventre et dos, Jambes, selon les muscles principaux), inversé quand un filtre est choisi.
- Cap de la semaine (lot 14e, `WeekCap`) : retiré au lot 20, les tuiles le remplacent. Le compte « tenus sur prévus » reste dans le domaine (`heldWeek`) pour `coach:revue`.
- Jour passé (lot 15) : même en-tête et même navigation du bas que l'accueil. Séance non notée : couverture et tuile atténuées, « Faite », « Pas faite » et « Autre chose » ; ni « Petits plus » ni « Aussi au programme » non faits. « Ajouter une note » marche aussi sans séance faite. Jour sans séance : carte postale (« Rien de prévu »).
- Tests (lots 15, 17a ; « repère » dans le code, « test » à l'écran) : le test de la semaine est une rangée sur surface en bas de l'accueil qui ouvre directement la feuille de saisie. Progrès (lot 21c, `/suivi` ; `/suivi/tests` y redirige) : « Cette semaine » avec « Noter » en contour (`WeekTestRow`), « Tests clés » en tuiles `KeyTestTile` à mini-courbe (`MiniCurve`) et ligne « depuis le départ », puis « Tous les tests » en rangées (vignette `ExoThumb`, nom, dernier résultat et date, ou « Pas encore fait », puis une barre d'un segment par niveau, pleins jusqu'au niveau atteint) ; la fiche (`TestView`, `/suivi/tests/:slug`) montre le résultat actuel, les paliers, « Ce que ça change », l'historique (dès deux résultats, une courbe `ReleveCurve` des cinq derniers, trait `--border-strong`, dernier point en `--foreground`, vote du 2026-12-20 ; la liste reste dessous, toucher une ligne la corrige) et un seul bouton plein « Noter » collant. La feuille (`ReleveSheet`, `RepereInput`) : niveaux en lignes (`LevelRow` : numéro, image si elle existe, texte), ou nombre ; « Fait le » ; « Enregistrer » plein, « Annuler » en texte. Un test en pause est montré avec sa raison, jamais proposé. Ni accent, ni retard, ni série.
- Fête (lot 15, `CelebrationOverlay`) : plein écran à la fin d'une séance ou à un nouveau palier ; couverture sur papier, taches d'aquarelle semées en confettis jusqu'aux bords de l'écran (`app/domain/confetti.ts` : canons, pluie, gerbe, ruban, éclat, à tour de rôle ; tailles mêlées, jamais symétrique, jamais sur la figure ; un mouvement par composition, `confetti-motion.ts` : arc, chute de papier, vague, éclat qui dépasse puis revient ; les grandes taches flottent ensuite une dizaine de secondes au plus, puis s'arrêtent), « Bravo », une citation avec son auteur un jour sur deux (`celebrateQuote`), les faits seulement pour un palier atteint, « Fermer » à l'encre sur papier. Un tap ferme. Mouvement réduit : l'image est posée d'emblée.
- Aperçu d'impression (lot 14e) : feuille blanche à l'écran dans les deux thèmes, pour que les postures à l'encre se lisent.
- Bandeau « Annuler » : `--surface-2`, contour `--border-strong`, collé au-dessus de la navigation du bas, fond opaque.

### Feuilles et dialogues
- Surface `--surface` sur voile `--scrim` (classe `bg-scrim`).
- Note d'exercice (`NoteSheet`) : si l'exercice a des écarts de forme (`gaps`), « Pas tout à fait la posture ? » et une puce de 48 px par écart, en contour ; choisie, elle est sur surface avec une coche et ses mots sont dans la note. Ouverte depuis la fête, elle passe au-dessus d'elle.
- Actions d'une feuille à saisie (`SheetActions` : note, repère, activité) : une seule rangée, « Annuler » en texte à gauche, l'action pleine à droite.
- Poignée (`SheetHandle`) en tête de toutes les feuilles (« Modifier », activité, menu du lecteur, ajustement, note) ; « Annuler » en bas des feuilles « Modifier » et d'activité.

### Icônes (`app/web/lib/seance-icons.ts`)
Lucide, 20 px (liste) ou 24 px (lecteur, accueil), trait 2. **Toujours avec leur libellé**, jamais
seules. Exceptions admises (lot 14a) : le bouton « Calendrier » de l'en-tête de l'accueil (retiré au lot 17a) et le
bouton ⇄ « Modifier » de la carte du jour, icône seule de 48 px avec un nom accessible (crayon et carnet ronds de 40 px depuis le 2026-12-21) ;
lot 14b : le ▶ des rangées (la rangée entière est le lien, son titre la nomme) et les contrôles ronds
de la couverture d'une fiche séance
(`aria-label` ou texte `sr-only`).

Lot 20 : « Trier », « Filtrer » et le « + » de Notes, ronds de 48 px avec un nom accessible. Signe du
coach (`CoachBadge`), le même partout : `message-square` sur un disque `--accent`.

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

## Studio (ordinateur, lots 22 à 24)

Mêmes jetons que le téléphone, plus dense. Trois colonnes partout : liste, ce qu'on modifie, ce qu'on
peut ajouter ; largeurs glissées et gardées, colonnes repliables, le centre garde toujours sa largeur
minimale. Cibles de 36 px au moins. On lit d'abord, on règle au toucher : la dose est un texte,
ses − / + s'ouvrent dessus, dans une largeur réservée ; le reste est dans un menu « … ».
Rien ne bouge quand un état change (`pnpm captures --sauts --demo --studio`) : la place d'un message
ou d'un bouton est réservée. Mots de tous les jours, jamais un nom de champ.

En-têtes de 112 px sur tous les écrans. Rangées de 56 px sans cadre, un filet entre deux ; une seule
rangée choisie à la fois, jamais d'ouverture au survol. Ce qui sert rarement est replié, avec son
compte ou son résumé sur la ligne. Textes serrés à 15, 13 et 11 px, au
studio seulement. Colonne de droite : trois onglets (travail, Références, Claude).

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
- **Do** accompagner chaque icône de son libellé.
- **Do** vérifier tout nouveau jeton dans `style.contrast.test.ts` (texte ≥ 7:1, contour ≥ 3:1).

### Don't:
- **Don't** utiliser du vert pour la réussite ni du rouge pour l'échec ou le manqué.
- **Don't** ajouter une ombre, un dégradé ou une deuxième famille de police.
- **Don't** réintroduire la palette Tailwind (`red-500`, `black/60`…).
- **Don't** afficher de popup pendant un minuteur.
