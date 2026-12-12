---
name: retours
description: Document de retours rapides pour sport-studio. Regroupe des choix à trancher (écrans, mots, images, contenu) dans une page HTML locale avec contexte, images, vote et note, enregistre les réponses en JSON, puis les applique. Utiliser quand plusieurs choix demandent l'avis de l'utilisateur, à la fin d'un travail en autonomie, ou pour « prépare un vote », « un document de retours », « lis mes retours », « applique mes réponses ».
---

# retours

Un lot de petites décisions, une seule page, quelques minutes pour répondre. Format :
`app/domain/retours.ts`. Tout reste dans `data/retours/` (gitignoré) ; jamais publié ni envoyé.

## Quand

- Trois choix ou plus attendent l'utilisateur, ou des choix visuels à comparer.
- Un seul choix : le demander dans la conversation.
- Un choix sans conséquence, ou déjà tranché par `DESIGN.md`, `PRODUCT.md` ou `CLAUDE.md` : le
  faire, ne pas le demander.

## 1. Écrire

`data/retours/<AAAA-MM-JJ>-<sujet>/questions.json` :

```json
{
  "title": "Nouvel accueil : tes avis",
  "date": "2026-01-02",
  "intro": "Réponds seulement à ce qui t'arrête.",
  "items": [
    {
      "id": "nom-section",
      "group": "Mots",
      "question": "Quel nom pour cette section ?",
      "why": "L'ancien nom n'était pas clair.",
      "context": ["app/domain/exemple.ts : SECTION_LABEL"],
      "images": [{ "src": "data/captures/demo-…/accueil.png", "label": "Accueil" }],
      "options": [
        { "id": "a", "label": "Premier nom" },
        { "id": "b", "label": "Second nom", "detail": "Plus court" }
      ],
      "current": "a"
    }
  ]
}
```

- `context` : où agir si la réponse change (fichier, constante, note). Toujours le remplir : il
  n'apparaît pas dans la page, il sert à appliquer sans rechercher.
- `current` : l'option déjà en place. Toujours avancer avec un choix par défaut raisonnable, pour
  que l'absence de réponse ne bloque rien.
- Sans `options` : « Ça me va » / « À corriger ». `multiple: true` : plusieurs réponses.
- `src` : depuis la racine du studio, ou `./image.png` dans le dossier du document. PNG, JPEG, WebP.
- Une question = une décision, en une phrase simple. `why` : court. Une image dès que c'est
  visuel, avec la même légende que l'option. Une vingtaine de questions au plus.
- Jamais de question médicale à trancher par vote : renvoyer vers le soignant.

## 2. Construire et relire

```text
pnpm retours creer [dossier]    questions.json → index.html
pnpm retours [dossier]          ouvre la page, enregistre chaque réponse dans reponses.json
```

Sans dossier : le plus récent. Regarder la page une fois avant de la donner. Ouverte par
double-clic, sans la commande, la page marche aussi : réponses gardées dans le navigateur, puis
« Copier » ou « Enregistrer » (fichier à passer à `lire`).

Donner à l'utilisateur la commande `pnpm retours` et le nombre de questions.

## 3. Appliquer

```text
pnpm retours lire [dossier] [fichier téléchargé]
```

- « À appliquer » : faire, à l'endroit indiqué par « où ». Une note l'emporte sur l'option choisie.
- « Rien à changer » et « Sans réponse » : garder ce qui est en place, ne pas reposer la question.
- Note ambiguë : la lecture la plus simple, et le dire.
- Regrouper par fichier, tester, montrer le résultat. Garder `questions.json` et `reponses.json`.
- Ne pas modifier une question déjà répondue : nouveau dossier pour un nouveau tour.
