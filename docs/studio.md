# Le studio (éditeurs)

Le studio sert à construire sur l'ordinateur : séances, exercices (PNG + métadonnées), programmes,
et tout ce que le coach lit de vous (matériel, objectifs, tests, consignes). Les réponses du coach
(`data/reponses/`) s'écrivent avec le skill `coach`, pas ici.
Il écrit les mêmes notes que celles décrites dans [donnees.md](donnees.md), sans YAML à la main.
Gestes du téléphone : [telephone.md](telephone.md).

## Lancer

```bash
pnpm dev     # appli + studio sur 127.0.0.1
```

Le studio n'existe qu'en dev : le build publié (GitHub Pages) ne contient ni ses écrans ni son
API. Il est à l'adresse `/#/studio`, qui ouvre le plan en cours.

Depuis le bureau (Ubuntu) : `tools/studio.sh` ouvre le studio dans le navigateur, et le démarre
s'il ne tourne pas déjà ; fermer la fenêtre de terminal l'arrête. Pour l'avoir dans le Dock, un
fichier `~/.local/share/applications/sport-studio.desktop` (hors du dépôt) l'appelle dans sa ligne
`Exec`, avec `Terminal=true` et `public/icone.svg` en icône ; si le dossier du projet change de
place, corriger ses chemins. Les applis maison du Dock partagent la même forme d'icône : fond plein
à la couleur de l'appli, filet noir à l'intérieur, un signe noir.

## Écrans

Six rubriques en haut, dans l'ordre du travail : **Profil · Objectifs · Plan · Calendrier · Séances · Exercices**. À droite, « Envoyer au téléphone »
(avec le nombre de changements pas encore envoyés) et le menu « … » : « Idées du coach », « Ouvrir dans l'appli » (la PWA de cet ordinateur, avec la date du bundle qu'elle a
chargé) et « Charger dans l'appli de cet ordinateur » (préparer le bundle et l'importer ici, pour
vérifier avant l'envoi).

**Profil, Objectifs, Plan, Calendrier, Séances et Exercices** sont des pages entières, décrites plus bas : on lit d'abord, on touche pour
modifier. Les autres écrans, dont « Tous les réglages › », ont la même forme : une **liste à gauche**, ce qu'on modifie **au centre**, ce qu'on
peut y mettre **à droite**. Les séparateurs se glissent et les colonnes se replient ; les largeurs
sont gardées.

La colonne de droite a trois onglets : ce qui sert à l'écran ouvert
(« Ajouter » pour une séance ou un programme), **Références** et **Claude**. On passe de l'un à l'autre sans perdre une recherche ni une conversation.

Sur les pages entières, tout s'enregistre seul, une demi-seconde après le dernier geste, et « Annuler » reste 8 secondes
(au calendrier, seulement si la ligne n'offre pas déjà le geste inverse). Sur un écran large (2000 px et plus), le texte grandit.
**Annuler et rétablir** sont toujours en haut, à gauche de l'envoi (Ctrl+Z, Ctrl+Maj+Z) : Plan, Séance, Exercice et Profil,
même après l'enregistrement, tant que la page du navigateur reste ouverte. Un exercice retiré puis remis retrouve aussi ses doses
du plan, sauf si le plan a changé entre-temps : c'est alors dit. Une note modifiée ailleurs vide cet historique.
Ailleurs, rien n'est écrit avant « Enregistrer » (ou Ctrl+S). Passer
d'une note à l'autre garde les changements en attente, tant que la page reste ouverte.

### Séances

Les séances du plan avec leur image, leurs jours et leur durée ; « Nouvelle séance » est dans « … ».
Une séance de bilan porte « Tests » : elle mesure, elle n'entraîne pas.

**Une séance** : son image, son but, les objectifs qu'elle sert, puis une seule liste d'exercices. Toucher un
exercice ouvre un volet à droite : la dose, « Voir l'exercice › »,
« Plus haut », « Plus bas », « Retirer », puis « Remplacer par » (des exercices semblables). Pour une séance du plan, la dose se lit semaine par semaine et
se change dans Plan. « Ajouter un exercice » ouvre le même volet. Un exercice en pause ou à surveiller
dit seulement « Voir avec le soignant ».

### Exercices

Les exercices du plan, ou tous ; on cherche par nom ou en touchant une partie du corps.

**Un exercice** : ses images, ses consignes, et les séances où il est. Toucher un
texte le corrige, partout où l'exercice sert. Ses autres réglages sont derrière « Tous les réglages › ».

### Calendrier

Ce qui a été fait et ce qui vient, avec les vraies dates ; le plan se construit dans Plan. À gauche le
mois, à droite la semaine du jour choisi : séances, tests, notes et réponses du coach.
Changer de mois montre ses jours : aujourd'hui s'il y est, sinon le 1er.

Toucher un jour montre ses notes et ses gestes : « Je l'ai fait », « Pas fait », « Décaler au lendemain » (même semaine, donc jamais le dimanche),
« Remettre ». Ces gestes vont dans le journal de l'ordinateur (`data/journal/`), **pas sur le téléphone** : une
séance décalée ici reste à sa place là-bas.

### Tous les réglages d'une séance

L'éditeur complet, ouvert par « Tous les réglages › » en bas d'une séance.

**À gauche** : « Nouvelle séance », une recherche, puis trois groupes : « Dans le programme » (celui en
cours ou à venir, les séances de chaque jour et les pauses), « Autres », et « Anciennes · n », repliées
(séances de programmes finis). Chercher ouvre les trois.

**Au centre**, la séance : couverture, nom, durée, exercices et jours, puis les phases. Une ligne par
exercice : poignée pour déplacer, posture, nom, et la dose en texte (« 3 × 12 · repos 60 s »). **Toucher
la dose** montre les − / + à la même place ; Échap ou une autre ligne les referme. Le menu « … »
d'une ligne porte le reste : « Remplacer », « Retirer », consigne personnelle, « Compter en », « Des
deux côtés », « Seulement certains jours », état (Normal, Prudence, En pause), nom affiché, monter,
descendre, changer de phase.

« Ajouter un exercice », sous une phase, ouvre la colonne de droite : le « + » ajoute alors dans cette
phase. « Ajouter une ligne de texte » (étape sans exercice) est dans le menu « … » de la phase.

Le menu de la séance règle le type, « Se fait dehors », « Pause bureau », « Chaque jour »,
« Séance légère » et « Version légère de… », la note de la séance et ses références ; on y copie ou
supprime la séance.

« Cette séance travaille », au-dessus des phases, compte les séries par geste ; déplié, il montre ce
qui revient deux fois et ce qui complète le reste de la semaine.

**À droite**, « Ajouter un exercice » : recherche par nom, zone ou muscle, puces
« Pousser », « Tirer », « Jambes » ; les autres filtres, dont « Avec mon matériel seulement » (d'après
`data/profil/materiel.md`), sont derrière « Filtrer · n ». « + » ajoute l'exercice, « ⓘ »
montre sa fiche, « Nouvel exercice » en crée un. Les notes que le studio ne sait pas lire sont en bas
de la liste.

**Nouvelle séance** demande « Partir de quoi ? » : un modèle (`data/modeles/`), une copie d'une
séance, ou une page vide. La note n'est créée qu'au premier enregistrement.

Une phase peut tourner en boucle, dans la note de séance : `rounds: {count: 6, between: 15, rest: 60}`
= 6 tours, 15 s entre deux exercices, 60 s entre deux tours. Une étape peut être un test (champ
`repere`). Les `id` d'étape sont stables : ils ne changent pas quand on déplace ou renomme.

**La fiche d'un exercice** s'ouvre depuis la liste de droite ou depuis sa ligne, sans perdre la
séance en cours. Elle s'enregistre à part, tout de suite.

### Plan

La page d'ouverture : tout le plan d'un coup d'œil, **une ligne par jour, une colonne par semaine**.

- **La grille.** Une bande = la même séance plusieurs semaines de suite, avec la dose de son exercice
  principal. Le nom court, le but, l'exercice montré et l'image se choisissent dans la note de la séance
  (`plan:`, voir `docs/donnees.md`). ↗ = plus que les semaines d'avant. Sous chaque semaine, ce qu'elle fait : on monte, on
  change, on allège. La ligne **Tests** montre les tests prévus et les séances de bilan.
- **Un jour.** Toucher une case ouvre le jour à droite : changer la séance (cette semaine, ou celle-ci
  et les suivantes), changer une dose semaine par semaine avec − / +, retirer le texte du jour.
- **À regarder.** Ce que le plan a d'inhabituel : hausse rapide, deux séances de force de suite, trop
  de tests, geste en attente d'un avis. Chaque point dit d'où vient sa règle, propose une correction
  quand il y en a une, ou « C'est voulu ». Dessous, ce qui attend un avis et le dernier avis de
  médecin ou de kiné, cité tel quel ; « Tous les avis › » mène aux autres. Rien n'est bloqué ni corrigé tout seul.
- **Régler le plan.** Nom, durée (3 à 8 semaines), objectifs et les séances qui y mènent.
  « Tous les réglages › » ouvre l'éditeur complet, décrit dessous.
- **Objectifs.** En toucher un éclaire les jours qui y mènent.
- **Les parties du corps**, en bas : celles qui font de la force, et quels jours. Plus la teinte est forte,
  plus il y a de jours.

**Ici, tout s'enregistre seul**, une demi-seconde après le dernier geste ; « Annuler » reste 8 secondes.
Le téléphone ne change qu'à l'envoi.

Vos règles viennent de `data/profil/regles.md` (facultatif) : une liste `regles` où chacune dit son
genre, ce qu'elle vise et pourquoi. Elles n'entrent jamais dans le bundle.

### Programme

Un programme = **une semaine type × un nombre de semaines**, plus ce qui change certaines semaines.

- **À gauche** : le programme en cours, ceux à venir, les passés, et « Nouveau programme ».
- **Au centre**, la **semaine type** : début, nombre de semaines (raccourcir demande confirmation) et
  sept jours. Toucher un jour pour le changer.
- **Évolution**, dessous : une ligne par semaine, avec seulement ce qui la distingue (jours, doses,
  tests). Toucher une semaine la montre au-dessus ; « Ajouter un changement » modifie un jour ou une
  dose ; × revient à la semaine type.
- Puis, repliés avec leur résumé : objectif et règles, ce que la semaine travaille, tests, notes, fin
  du programme.
- **À droite** : les séances et activités, à tirer sur un jour, ou à toucher avant de choisir le jour.

**Nouveau programme** pose quatre questions : objectif, début et durée, jours, rôle de chaque jour
(force, souplesse, cardio, repos). Le rôle trie les séances proposées ; rien n'est rempli tout seul.

Si deux programmes se chevauchent, le dernier commencé est « en cours », comme sur le téléphone.

Le menu « … » du programme : « Préparer la suite » (nouveau programme qui garde la semaine type,
l'objectif, les règles et les tests clés) et « Supprimer ».

### Profil

`/studio/profil` montre la fiche (`data/profil/fiche.md`) : âge, taille, quotidien, courbe du poids (fiche
et journal), « Endroits surveillés » (silhouette numérotée, un seul endroit ouvert : ses douze
derniers mois, tes notes, puis les avis de soignants, cités et datés), prochain rendez-vous, historique en frise.

On lit d'abord ; un crayon ou « + Ajouter … » ouvre un volet, et rien ne s'écrit dans `fiche.md` avant
« Enregistrer » ; « Annuler » remet le bloc d'avant. Fermer un volet modifié ne perd rien : il demande de choisir.
Une fois enregistré, annuler et rétablir sont en haut (Ctrl+Z, Ctrl+Maj+Z). « Supprimer » agit tout de suite. Si la fiche a changé ailleurs entre-temps, rien n'est écrasé.

**Un endroit dans le temps** : chaque case de la bande est une semaine, teintée par la plus forte intensité notée ; la
toucher montre ses notes. « Noter » : tes mots, moins bien / pareil / mieux, une intensité de 0 à 10, un jour ou une
période ; tout est facultatif sauf la date. Les notes et les avis se replient ; trois sont montrés, le reste sous « Toutes les
notes ». Celles du téléphone portent « Téléphone » et se corrigent là-bas. Le téléphone ne reçoit que le nom des
endroits et leur dernière intensité, avec sa date.

Le corps de la note n'est jamais touché ; les autres notes du profil restent la référence, la fiche suit.

**Matériel** : le crayon ouvre la liste des objets, à cocher « Chez moi » ou « Dehors », et une remarque. Il s'écrit dans
`data/profil/materiel.md`, au clic sur « Enregistrer » ; annuler et rétablir, en haut, le concernent aussi.

L'historique se filtre (activités, gênes, rendez-vous et examens, endroit, année), se copie et s'exporte en PDF tel
qu'il est filtré. Une fiche invalide dit où corriger, jamais ce qui est écrit.

### Objectifs

`/studio/objectifs/<n>` : la liste à gauche (« En premier », « Ensuite »), un objectif à droite. On y lit où on
en est, la prochaine étape, le prochain test, le chemin, les exercices et les jours du plan qui y mènent.
Le numéro est le rang affiché : l'adresse ne dit rien de l'objectif. Un résultat déclaré n'est
jamais montré comme mesuré. Un objectif suivi par un test de poids montre aussi la courbe des pesées.

Champs facultatifs d'un objectif dans `data/profil/objectifs.md` : `titre`, `image` (PNG du catalogue),
`test` (slug d'un repère), `etapes` (sans test), `paliers` (poids visés, du plus haut au plus bas), `declare`
(`{texte, valeur?, date?}`, dit avant toute mesure), `exercices`, `activites`
(du plan), `niveaux` (textes liés à un niveau du test : `{niveau, valeur?, suite?, avant?, quand?, note?}`), `methode` (`{texte, jusqua?}`), `attention`.

« Modifier les objectifs › » ouvre `/studio/objectifs/modifier` : texte, rang et ordre des objectifs. « Ses tests » mène à ceux qui
suivent l'objectif, « Tous les tests › » à la liste (`/studio/tests`), où l'on en crée, modifie ou supprime.

### Footing

`/studio/parcours` (menu « … ») : les parcours de footing, chacun avec son tracé, sa distance et ses passages. Au
crayon, un volet règle le nom, la distance et les passages. Un fichier GPX donne le tracé. Une case montre ou
cache la carte derrière le tracé, qui reste toujours visible. Tout s'écrit dans `data/parcours/footing.md`.

### Notes entières du profil

Contexte, historique, avis de soignants et points faibles restent des notes dans `data/profil/`, à écrire dans
Obsidian ou avec le coach : jamais dans le bundle, un avis se cite tel quel. Le studio n'a plus d'écran pour elles.
Les fichiers de `data/profil/pieces/` ne sont ni montrés ni servis.

### Références

L'onglet « Références » cherche dans ce qui est déjà sur l'ordinateur : tes notes de savoir et
tes sources. Il montre la note et, pour une source, ses exercices reconnus, à ajouter à la séance ouverte. Rien n'est cherché sur le web.

Un exercice ou une séance porte jusqu'à trois liens : une page web, ou un lien interne (exercice,
séance, source, savoir). Une note publique n'accepte que des liens web, et seuls ceux-là partent au
téléphone. Un lien interne vers une note disparue s'affiche « introuvable » et ne bloque rien.

### Claude

L'onglet « Claude » pose une question sur l'écran ouvert, brouillon compris. Il passe par la commande
`claude` de cet ordinateur (Claude Code installé et connecté) : aucune clé dans le studio.

- **Il propose, tu décides.** Il lit seulement ; il n'écrit aucune note. Un exercice cité s'ajoute à la
  séance avec « + », comme un ajout à la main.
- **Ce qui part.** La question, l'écran ouvert et les notes qu'il lit sont envoyés à Anthropic par
  ton compte Claude. Sans rien cocher : catalogue, séances, programmes, tests, sources, savoir sport et
  matériel, y compris l'état d'un exercice (Prudence, En pause) et ce que tu as écrit dans ces notes.
  Le profil, le journal, les consignes et le savoir médical ne s'ajoutent que si « Avec mon profil et
  ma santé » est coché. `data/profil/pieces/` n'est jamais lu.
- **Pas un soignant.** Aucun diagnostic ni traitement ; une étape en pause ou en prudence renvoie au
  soignant.

« Arrêter » coupe la réponse. Rien de tout cela n'existe dans l'appli publiée ni sur le téléphone.

### Envoyer au téléphone

« Envoyer au téléphone » propose d'abord d'enregistrer ce qui attend, valide les notes, écrit le
bundle et le copie sur le téléphone branché en USB. Si des notes sont à corriger, elles sont listées
et rien ne part ; une séance qui demande un matériel absent peut partir « quand même ». Le bouton compte ce qui a changé
depuis le dernier envoi (« · 3 changements ») et dit « Téléphone à jour » sinon. En wifi : `pnpm share`.

Après la copie, la date et l'heure des données (rien d'autre) sont publiées en ligne : c'est ce qui dit
au téléphone qu'il faut importer. Sans réseau, le message d'envoi le signale.

### Adresses

| Écran      | Adresse               | Création              |
| ---------- | --------------------- | --------------------- |
| Profil     | `profil`              |                       |
| Objectifs  | `objectifs/<n>`, réglages : `objectifs/modifier` |  |
| Plan       | `plan/<slug>`         | `programmes/_nouveau` |
| Calendrier | `calendrier`          |                       |
| Séances    | `seances/<slug>`, réglages : `seances/<slug>/reglages` | `seances/_nouvelle` |
| Exercices  | `exercices/<slug>`, réglages : `exercices/<slug>/reglages` | `exercices/_nouveau` |
| Programmes | `programmes/<slug>`   | `programmes/_nouveau` |
| Tests      | `tests/<slug>`        | `tests/_nouveau`      |
| Consignes  | `conseils/<slug>`     | `conseils/_nouveau`   |
| Footing    | `parcours`            |                       |
| Idées du coach | `propositions/<note>` | le coach seul     |

Les chemins de création commencent par `_`, qui n'entre jamais dans un slug. Les anciens liens
(`moi`, `catalogue/…`, `propositions/<note>/seance` ou `/programme`) mènent au bon écran.

## Règle d'écriture

Chaque enregistrement est contrôlé avant d'écrire.

- **Version d'abord.** Si la note a changé sur le disque depuis l'ouverture (Obsidian, Claude),
  le studio affiche « La note a changé ailleurs » : « Recharger » reprend la version du disque
  (vos changements sont perdus) ; « Garder ma version » conserve votre saisie, mais le prochain
  enregistrement sera refusé de nouveau tant que vous n'avez pas rechargé.
- **Pas de nouvelle erreur.** Un enregistrement qui ajouterait des erreurs est refusé, le
  formulaire reste tel quel. Exemple : retirer d'une séance (`renfo-demo`) une étape que le
  `change` d'un programme vise.
- **Commentaires YAML perdus.** Le frontmatter est réécrit en forme canonique, les commentaires
  `#` disparaissent. Le studio demande confirmation avant. Le corps de la note est conservé.
- **Forme canonique.** Une note enregistrée par le studio est réécrite entièrement : l'ordre des
  champs et la mise en forme peuvent changer par rapport à l'original.

## Notes invalides

Une note qui ne passe pas la validation s'ouvre en **lecture seule**, avec la liste des erreurs
et un lien pour l'ouvrir dans Obsidian. On la corrige là, puis on recharge.

## Publier un exercice

Un exercice créé est privé (`data/catalogue/`) par défaut. « Publier » le déplace vers
`catalogue/` (note + PNG), c'est-à-dire le dépôt **public**, poussé sur GitHub. Une confirmation
est demandée, et la publication est bloquée tant qu'il reste des changements non enregistrés.
Rien de personnel ne doit être dans la note publiée (voir « Règle de partage » dans
[donnees.md](donnees.md)). Équivalent en ligne de commande : `pnpm exo:publish <slug>`. Dépublier
n'existe pas.

## Ajouter ou reprendre un exercice

Le skill Claude Code `catalogue` prépare la fiche d'un exercice et nettoie son image. Il n'écrit
que dans `catalogue/` et `data/catalogue/`, propose avant d'écrire, et ne publie jamais.

- **Nouveau** (« ajoute un exercice … ») : le skill propose slug, nom, type, zones, geste (renfo),
  muscles, articulations, matériel,
  dose générique, consignes (voir « Consignes » dans `donnees.md`) et postures prévues. Il donne ensuite le prompt Gemini, une copie par
  posture. Vous générez l'image dans Gemini et donnez le chemin du PNG ; le skill lance
  `pnpm exo:image`, écrit la note (privée, dans `data/catalogue/`) après accord, puis
  `pnpm compile`.
- **Reprise** (« reprends `<slug>` ») : le skill lit la note, dit ce qui manque et propose un
  avant / après. Il ajoute ou corrige ; une consigne n'est jamais effacée ni réécrite sans votre
  accord sur cette consigne. L'image n'est refaite que si vous fournissez un nouveau PNG.

Le prompt Gemini vit dans le skill (`.claude/skills/catalogue/SKILL.md`). Il demande un **fond
blanc pur uni**, jamais « transparent » (Gemini dessinerait un faux damier), et aucun texte dans
l'image.

`pnpm exo:image <png> <slug> [--posture <n>] [--couleur]` rend le fond transparent, recadre la figure avec une
marge et ramène le grand côté à 768 px (jamais d'agrandissement). L'image va à côté de la note
(`catalogue/` ou `data/catalogue/`, par défaut ce dernier) : `<slug>.png`, ou `<slug>-<n>.png`
avec `--posture <n>` (n ≥ 2). Une image existante est remplacée (message « remplacée »). La
commande n'écrit que l'image, jamais la note.

Elle refuse, sans rien écrire (code de sortie 1) : fond pas uni, faux damier, couleurs (gris
uniquement), image vide après détourage, fichier introuvable ou qui n'est pas un PNG, slug
invalide, `--posture` invalide. Dans les quatre premiers cas, regénérer l'image avec le prompt du skill. Elle signale sans refuser un petit logo
retiré dans un coin, une petite source ou un fichier lourd.

`--couleur` sert aux anciennes images en couleur (celles migrées du vault) : pas de refus
« couleurs », et les grandes zones de fond enclavées (mur vu de face, vide entre bras et jambe)
deviennent aussi transparentes. Une image neuve reste en gris, avec le prompt du skill.

`pnpm postures:reprise` passe toutes les postures de `catalogue/` et `data/catalogue/` en mode
couleur : à sec par défaut (une ligne par image, poids avant → après), `--ecrire` pour réécrire en
place (une image illisible est signalée, les autres sont traitées). `--ecrire` refuse si `data/` n'est pas son propre dépôt git ou si `data/catalogue/` ou
`catalogue/` ont des modifications non commitées (le retour arrière passe par git). Repasser sur une image déjà détourée
ne la change qu'à peine (arrondi d'un pixel, tache de coin).

`pnpm postures:encre [<image.png> …]` passe les postures à l'encre : figure en niveaux d'encre,
flèches de mouvement en rouille. À sec par défaut ; `--ecrire` copie d'abord l'original en couleur
dans `data/archives/postures-couleur/`, puis réécrit l'image. Une image déjà à l'encre est laissée
telle quelle : relancer la commande après chaque image ajoutée. Elle liste les images à regarder
(rouge trop rare pour une flèche sûre, ou si étendu que c'est peut-être un vêtement). Pour revenir
en arrière : recopier l'original dans le dossier du catalogue.

Corriger une image : `--fleche x,y,l,h` (rectangle en pixels autour d'une flèche bleue, ou rouge quand
le rouge a débordé sur la figure) et `--efface x,y,l,h` (texte incrusté), répétables, une seule image
à la fois. L'image est refaite depuis son original en couleur, qui n'est pas modifié. Un rectangle
n'agit que sur les tracés entièrement contenus en lui : il peut mordre sur la figure sans l'abîmer.

## Supprimer

Un exercice ou une séance **utilisé** ne peut pas être supprimé : le studio affiche la liste de
ce qui l'utilise (par exemple `planche` dans `renfo-demo`, ou une séance dans un programme).
Retirer d'abord les usages.

## Reporter les niveaux

Quand un programme est fini, ses paliers peuvent devenir la nouvelle base des séances.

1. « Reporter les niveaux » n'est permis qu'une fois le programme **terminé** (aujourd'hui ≥
   début + nombre de semaines). Avant, le bouton est grisé, avec la raison. L'aperçu est
   calculé à l'ouverture ; il se referme si le programme est modifié entre-temps.
2. Une fenêtre montre l'aperçu avant → après et les programmes concernés, puis demande
   confirmation.
3. Le bouton est grisé tant que le programme n'est pas enregistré.

« Préparer la suite », dans le menu du programme, crée le programme suivant.

## Limite connue

Quand on modifie un exercice **existant**, un PNG ajouté est envoyé **tout de suite**. Si on
n'enregistre pas, il reste à côté de la note : dans `data/catalogue/`, ou dans `catalogue/` (public)
si l'exercice est publié. La garde anti-fuite (`pnpm leak-guard`, hook pre-commit) refuse de
commiter un PNG de `catalogue/` qu'aucune posture ne cite ; il faut alors le supprimer à la main.
En revanche, **à l'enregistrement**, le PNG d'une posture retirée est supprimé tout seul (sauf si
une autre note le cite). À la création d'un exercice, les PNG ne partent qu'à l'enregistrement, et
un PNG resté sur le disque sans note qui le cite est écrasé.

## Consignes

**« … » › Mes consignes** liste les conseils par ancre (exercices puis séances) : texte, source, date,
« inactif » le cas échéant, et une mise en garde quand un exercice dépasse 2 conseils actifs ou une
séance 3 (le téléphone n'en affiche pas plus). On y modifie, crée ou désactive une consigne ; « Ma
consigne », dans le menu d'une ligne de séance, en écrit une sans quitter la séance. Un exercice ou
une séance visé par une consigne ne peut pas être supprimé.

## Idées du coach

Le coach est un skill Claude Code (`coach`), pas une fonction de l'appli : il lit le journal, le
profil et le savoir, puis **propose**. Il n'écrit que dans `data/propositions/` ; vous décidez dans le
studio, menu « … » › **Idées du coach** (`/studio/propositions`). Celles de plus de sept jours sont repliées sous
« Anciennes ».

Une idée s'ouvre dans l'éditeur habituel, avec ses raisons et ses sources à droite. On peut la
modifier avant de décider :

- **« Je prends »** écrit la séance ou le programme. Si quelque chose l'empêche, « n points à régler »
  mène à chaque point ; par exemple, un programme attend que ses séances soient prises.
- **« Garder pour plus tard »** garde vos changements dans l'idée, qui reste en attente.
- **« Non merci »** ne crée rien.

Après une décision, l'idée suivante s'ouvre.

- **Séance légère** : un brouillon `variantOf: <base>`, `light: true`. `coach:check` refuse une
  variante plus dure que sa base (dose plus haute, repos plus court, pause ou prudence levée, ordre
  changé). Une fois au téléphone, l'imprévu la propose.
- **Programme** : complet, ou suite d'un programme existant (elle remplace les blocs pas encore
  commencés ; le passé et la semaine en cours restent). La répartition des objectifs est montrée ;
  une répartition incomplète ne bloque pas « Je prends », elle reste une erreur de `coach:check`.
- **Point** : une ligne par étape (monter, tenir, descendre, voir avec le soignant). Accepter,
  modifier ou refuser chaque ligne ; « Appliquer » prend effet la semaine suivante ; « Clore » traite
  l'idée sans toucher au programme.
- Étape `paused` / `caution` : seule action permise, voir avec le soignant, jamais de dose.
- Les avertissements de règles (ordre de séance, tenue passive hors retour au calme, 48 h entre deux
  jours de jambes) n'empêchent jamais d'enregistrer.

**Revue** (« revue de la semaine », « revue du mois ») : le coach lit `pnpm coach:revue
[semaine|mois] [AAAA-MM-JJ]` (jours tenus, séances, imprévus, douleurs, notes et
état des repères, en faits), répond en quelques lignes et ne propose au plus que trois suites (séance légère, point,
conseil), écrites seulement après accord. La revue ne s'écrit pas en proposition.

**Repères** : chaque proposition cite les tests utilisés et ce qu'ils décident (champ `decides` de la
note). Un test aide à choisir une variante ou un exercice ; seul, il ne monte jamais une dose.

**Programme** (« fais-moi un programme », « bloc suivant ») : le coach lit vos objectifs
(`data/profil/objectifs.md`, écrit avec vous), montre d'abord la semaine type dans la conversation,
puis écrit les propositions de séance et la proposition de programme après votre accord.

`pnpm coach:check [fichier]` valide les propositions (toutes sans argument) et les notes de
`data/savoir/` et `data/conseils/`. Le skill `import-vault` copie les notes sport utiles du vault `secondbrain`
(`vaultDir` dans `studio.config.json`) vers `data/profil/` et `data/savoir/`, après accord. Le skill `savoir` propose des sujets, puis, après accord, écrit des notes
sourcées dans `data/savoir/` à partir des seuls sites de la liste blanche
(`app/domain/savoir-sources.ts`), que `coach:check` vérifie.
