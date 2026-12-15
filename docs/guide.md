# Guide d'utilisation

Comment passer des notes sur l'ordinateur à la séance sur le téléphone, et comment vérifier
l'appli. Formats des notes : [donnees.md](donnees.md). Gestes sur le téléphone :
[telephone.md](telephone.md).

## Vue d'ensemble

```
notes Markdown (catalogue/, data/)  --pnpm compile-->  data/build/bundle.zip
                                                              |
                                           copie (USB, Fichiers, partage)
                                                              v
PWA sur le téléphone  <--installée depuis une adresse HTTPS--  build (dist/)
  importe le bundle, guide la séance, tient le journal
```

L'appli (le code) et le bundle (tes séances) voyagent séparément. Le build ne contient aucune
donnée perso ; le bundle ne passe jamais par Internet.

## 1. Installer l'outillage (une fois)

```bash
pnpm install                       # dépendances + hook pre-commit (garde anti-fuite)
pnpm exec playwright install chromium   # navigateur des captures (si absent)
```

## 2. Sur l'ordinateur

| But | Commande | Résultat |
| --- | --- | --- |
| Valider les notes, fabriquer le bundle | `pnpm compile` | `data/build/bundle.zip` (refusé si une note est invalide) |
| Travailler sur l'appli | `pnpm dev` | <http://127.0.0.1:5173> (rechargement à chaud, sans service worker) |
| Construire l'appli | `pnpm build` | `dist/`, servi sous `/sport-studio/` (GitHub Pages) |
| Voir le build comme en vrai | `pnpm preview` | <http://localhost:4173/sport-studio/>, avec service worker et hors ligne |
| Captures des écrans | `pnpm captures` | `data/captures/<horodatage>/` (voir § 4) |
| Jetons du thème pour Figma | `pnpm figma:tokens` | `data/figma/code-tokens.json` (couleurs des deux thèmes, rayons, échelle de texte) |
| Écarts de jetons avec Figma | `pnpm figma:diff` | tableau des écarts avec `data/figma/export.json` (export fait par le skill `figma` ; clé du fichier dans `data/figma.json`, gitignoré) |
| Fiches du jour, fiches séance et calendrier en PDF | `pnpm pdf` | `data/pdf/` (voir § Imprimer) |
| Document de vote | `pnpm retours [dossier]` | ouvre `data/retours/<date>-<sujet>/` dans le navigateur ; les réponses s'écrivent dans `reponses.json` (`creer` : refait la page, `lire` : résume les réponses) |
| Tests, types, style | `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format` | |

Dans le navigateur de l'ordinateur, l'appli s'utilise comme sur le téléphone : Paramètres → Données,
« Importer les séances », choisir `data/build/bundle.zip`. Les données vivent dans l'IndexedDB du
navigateur (une par adresse : `5173` et `4173` sont deux appareils différents).

## 3. Sur le téléphone

Une PWA s'installe depuis une **origine sûre** : HTTPS, ou `localhost`. Une adresse de réseau
local en `http://192.168…` ne suffit pas (ni service worker, ni installation, ni Wake Lock).

### A. Par USB, sans rien publier (essais)

1. Téléphone : *Paramètres → À propos → Numéro de build* (7 taps) pour les options développeur,
   puis *Débogage USB*. Brancher, accepter l'empreinte de l'ordinateur.
2. Ordinateur : `pnpm build && pnpm preview`.
3. Chrome de l'ordinateur : `chrome://inspect/#devices` → *Port forwarding* → `4173` vers
   `localhost:4173`, case cochée.
4. Chrome du téléphone : `http://localhost:4173/sport-studio/`.

Le téléphone voit alors l'ordinateur comme `localhost`, donc une origine sûre : hors ligne, Wake
Lock, vibration et son se testent. `chrome://inspect` donne aussi la console du téléphone.
Limite : l'installation depuis `localhost` peut donner un simple raccourci, sans l'entrée
*Partager → Sport Studio* ; pour le partage, passer par B.

### B. Par une adresse HTTPS publique (usage normal)

Cible prévue : GitHub Pages, `https://<compte>.github.io/sport-studio/` (d'où la base
`/sport-studio/` du build). Pré-requis, pas encore en place :

1. un dépôt GitHub `sport-studio` (le dépôt local n'a pas encore de remote) ;
2. un déploiement Pages du dossier `dist/` (workflow GitHub Actions `pnpm build`).

Seul le code part sur GitHub : `data/` est gitignoré et la garde anti-fuite refuse tout commit qui
y touche.

### Ensuite, dans tous les cas

1. Ouvrir l'adresse dans **Chrome**, menu → *Installer l'application*. Vérifier que Sport Studio
   figure dans *Paramètres → Applications* : sinon ce n'est qu'un raccourci (Firefox, Samsung
   Internet, ou *Ajouter à l'écran d'accueil*), et *Partager → Sport Studio* n'apparaît pas.
   Désinstaller le raccourci et réinstaller depuis Chrome.
2. Copier `data/build/bundle.zip` sur le téléphone (câble USB et Fichiers, par exemple).
3. Importer : Paramètres → « Synchroniser » (dossier choisi une fois) ou « Importer les séances », ou dans Fichiers, *Partager → Sport Studio*.
4. Faire la séance : voir [telephone.md](telephone.md).
5. De temps en temps : Paramètres → « Exporter le journal » (« Synchroniser » le fait aussi), et ramener le fichier sur l'ordinateur.

À chaque changement de notes : `pnpm compile`, recopier, réimporter. Le journal est conservé.
Une mise à jour de l'appli arrive seule à la réouverture suivante (service worker).

## Suivi et page d'un jour

Le bilan est une séance de tests (un écran par test) ; « Mes tests » annonce le prochain. Le bilan
de départ (une fois, au début) se lance depuis l'accueil. Sous une
note, une « Réponse du coach » peut apparaître. Pour la recevoir : publier l'appli, l'ouvrir une fois,
puis envoyer le bundle.

L'onglet Suivi tient en une page : la semaine (« 3 jours tenus sur 4 prévus »), le mois (‹ › pour
changer de mois, « n jours tenus »), la grille des jours en tuiles, puis les rangées Programme, Mes
tests et Mes notes. La page d'un jour porte en tête
la bande de la semaine : le jour affiché a un contour épais, aujourd'hui un contour franc. Toucher
un autre jour remplace la page (un seul « retour » ramène d'où l'on vient) ; toucher aujourd'hui
ramène à l'accueil.

## Imprimer

Trois vues d'impression, fond blanc, lisibles en noir et blanc : la **fiche du jour** (une page A4
portrait par jour de la semaine, sans date : une grille de cartes avec nom, posture et dose, toutes
les postures à la même taille ; élément principal, autres séances, activités, puis pause bureau),
les **fiches séance** (A4 paysage, une page par séance, doses de la semaine) et le **calendrier du
mois** (A4 paysage, une case par jour). Chaque page porte en pied les consignes de sécurité.
À l'écran, l'aperçu est une feuille blanche, même en thème sombre.
Dans l'appli : `#/imprimer/jour/lun?semaine=N` (« Fiche du jour » dans
Paramètres → Impression, ou le bouton « Imprimer » de la page d'un jour si le réglage « Bouton
« Imprimer » sur chaque jour » est coché), `#/imprimer/seances?semaine=N` et `#/imprimer/mois/AAAA-MM`
(bouton Imprimer, ou `Ctrl+P`). Une seule séance : « Imprimer » en haut de sa fiche ouvre `#/imprimer/seances?seance=<séance>` ; sans étape à imprimer, la vue dit « Rien à imprimer pour cette séance. ». Les étapes en pause ne sont jamais imprimées ; seuls les
ajustements « Les prochaines fois aussi » comptent sur papier, pas « Cette fois ». Mise en
page : une page par jour, postures de même taille, accent rouille
seulement sur le filet d'en-tête.

```bash
pnpm pdf                   # tes notes (compilées en mémoire), semaine du jour
pnpm pdf --semaine 2       # une autre semaine du programme
pnpm pdf --date 2026-12-03 # simuler un autre jour
pnpm pdf --demo            # studio fictif, écrit dans data/pdf/demo/
```

Sortie dans `data/pdf/` (gitignoré) : `AAAAMMJJ_lundi.pdf` à `AAAAMMJJ_dimanche.pdf` (un par jour
qui a une fiche), `AAAAMMJJ_seances-sN.pdf` et un `AAAAMMJJ_mois-AAAA-MM.pdf` par mois du
programme. Options communes avec `captures` :
`--bundle chemin.zip`, `--url http://localhost:4173/sport-studio/`.

## 4. Vérifier l'appli

### Captures automatiques (sombre × 3 formats : 360×640, 412×915 et 1440×900 ; clair en option)

```bash
pnpm captures             # ton bundle (data/build/bundle.zip), date du jour
pnpm captures --demo      # studio fictif app/demo/studio, lundi 2026-11-30
pnpm captures --clair     # le thème clair en plus
pnpm captures --date 2026-12-03T09:00            # simuler un autre jour
pnpm captures --url http://localhost:4173/sport-studio/   # viser le build (pnpm preview)
```

Le script lance l'appli (serveur Vite) sauf si `--url` est donné, puis, pour chaque format (et chaque thème avec `--clair`), dans un navigateur vierge : accueil vide, Paramètres → Données (vide, fichier invalide, import), accueil, chaque
séance, le lecteur de la séance du jour pas à pas (minuteur avancé par une horloge simulée,
« Passer », menu, une vue avec le réglage « Anneau » ; le rapport dit si le minuteur, le bouton
principal ou l'avertissement sortent de l'écran), l'accueil une fois la séance faite, la page d'un jour
passé et d'un jour à venir, l'impression d'une séance, le détail d'une entrée, le calendrier (le mois courant, la suite de « À venir » et le mois précédent s'ils existent), Paramètres (l'écran en groupes et la page Données).

Il écrit dans `data/captures/<horodatage>/` (gitignoré : les captures montrent tes séances) :

- `index.html` : planche, une ligne par écran, une colonne par format ; ouvrir dans le
  navigateur, cliquer une vignette pour la taille réelle ;
- `rapport.md` : ce que le script repère seul (défilement horizontal, cible tactile < 48 px,
  erreur JavaScript, étape impossible, par exemple aucune séance ce jour-là).

À l'œil, sur la planche : texte coupé ou chevauché, minuteur et bouton principal visibles sans
défiler en 360×640, contraste des avertissements, image de posture lisible ; avec `--clair`, cohérence
entre sombre et clair.

À la main (DevTools, `Ctrl+Shift+M`), pour un cas précis : formats ajoutés via *Dimensions →
Edit*, sombre ou clair via *More tools → Rendering → prefers-color-scheme*. Dans l'appli, Paramètres →
Affichage propose le thème (Système / Sombre / Clair).

### Sur un vrai téléphone

Ce que l'émulation ne montre pas. Noter chaque défaut avec l'écran, le mode et l'étape.

| Point | Comment le tester | Attendu |
| --- | --- | --- |
| Installation | Menu Chrome → *Installer l'application* | Icône sur l'écran d'accueil, ouverture sans barre d'adresse |
| Partage | Fichiers → appui long sur `bundle.zip` → *Partager* → *Sport Studio* | Paramètres → Données s'ouvre, fichier reçu affiché, « Confirmer » le valide |
| Hors ligne | Ouvrir une fois, mode avion, fermer l'appli (balayer), rouvrir | Accueil, séance et minuteur fonctionnent |
| Wake Lock | Mise en veille réglée à 15–30 s, lancer une étape plus longue | L'écran reste allumé pendant la séance, s'éteint à nouveau ensuite |
| Vibration | Laisser finir une tenue ou un repos ; puis la couper dans Paramètres | Vibre en fin de segment ; plus rien une fois coupée (pas de vibration web sur iPhone) |
| Son | Volume **média** monté ; essayer en mode silencieux et avec un casque | Bip en fin de segment |
| Lisibilité à 2 m | Téléphone posé au sol, debout ; en plein jour et pièce sombre, en Sombre et en Clair (forcés dans Paramètres) | Minuteur, nom de l'étape et action principale lisibles sans se pencher |
| Interruption | Verrouiller l'écran, recevoir un appel, changer d'appli pendant un minuteur, revenir | Temps et étape justes, rien de perdu |
| Conseils | Séance avec conseils ; lancer l'étape, puis couper une source dans Paramètres | Lignes à leur ancre, minuteur et action principale jamais cachés ; plus rien de la source coupée, avertissement `caution` toujours là |
| Étape chargée | Étape avec côté (« Côté gauche · puis droit »), avertissement `caution` et « Ensuite » pendant le repos | L'avertissement `caution` reste visible, avec « Ensuite » |
| Journal | Finir une séance, ouvrir le calendrier (date de l'accueil) → le jour, puis Paramètres → Données → « Exporter le journal » | Jour marqué fait, détail de la séance ; fichier `journal-AAAA-MM-JJ.json` partagé ou téléchargé |
