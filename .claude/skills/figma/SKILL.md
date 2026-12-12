---
name: figma
description: Garder le fichier Figma et le code de la PWA sport-studio identiques (jetons, composants, écrans). Trois modes — vérifier (écarts de jetons et comparaison écran par écran), implementer (Figma → code), repliquer (code → Figma). Utiliser quand l'utilisateur parle de Figma, de maquette, de parité design / code, ou avant de dire qu'un écran est fini.
---

# Parité Figma ↔ code

Outils : `pnpm figma:tokens`, `pnpm figma:diff`, tables `design/figma-token-map.json` (variable
Figma ↔ propriété CSS) et `design/figma-map.json` (écrans et composants). Captures : skill
`captures`. Système visuel : `DESIGN.md`.

**Clé du fichier Figma** : lue dans `data/figma.json` (`{"fileKey": "…"}`, gitignoré). Jamais dans
un fichier suivi, un commit, une note de skill ou un message de commit. Fichier absent → demander
la clé (ou l'URL du fichier) à l'utilisateur et l'y écrire. Ouvrir une session Figma
(`create_session`) avec cette clé avant tout appel, puis passer `sessionId` partout.

## Qui fait foi

| Sujet | Fait foi | En cas d'écart |
| --- | --- | --- |
| Jetons (couleurs, rayons, échelle de texte) | Le code (`app/web/style.css`, contrastes testés) | Corriger la primitive Figma |
| Écran en cours de dessin (page « Essais », `status: essai`) | Figma | Coder d'après Figma |
| Écran livré (`status: livré`) | Le code | Corriger Figma (mode `repliquer`) |
| Composant | Un composant Figma = un composant Vue | Créer celui qui manque, noter le lien dans la table |

## Figma d'abord ou code d'abord ?

| Changement | Ordre |
| --- | --- |
| Nouvel écran, nouveau composant, nouvelle mise en page | Figma (page « Essais ») → validation de l'utilisateur → code → pages « Écrans — Sombre / Clair » |
| Nouveau jeton, valeur de jeton | Code (`style.css` + test de contraste) → Figma (primitive, puis variable) |
| Correction d'un écran livré (bug, texte, état) | Code → Figma |
| Variante ou état d'un composant existant | Figma si la forme change ; code si c'est un comportement |

## Mode `verifier`

1. **Jetons.** Lancer l'extrait ci-dessous avec `use_figma` (lecture seule, `skillNames:
   "figma-use"`), écrire le JSON rendu dans `data/figma/export.json`, puis :

   ```bash
   pnpm figma:diff                 # écarts, sortie 1 s'il y en a
   pnpm figma:diff --tolerance 0   # sans la tolérance d'arrondi (±1 par canal)
   pnpm figma:tokens               # jetons du code → data/figma/code-tokens.json
   ```

   Écarts : `valeur`, `absent de Figma`, `absent du code`, `non associé (code)` / `(Figma)` (la
   table ne couvre pas ce jeton : l'associer ou l'ignorer avec une raison), `sans alias` (une
   variable de `Couleur` porte une valeur brute au lieu de viser une primitive).

2. **Écrans.** Lancer `pnpm captures --demo --clair` (sans `--clair`, sombre seul). Pour chaque écran de `design/figma-map.json`, dans
   les deux thèmes : `get_screenshot` du nœud Figma, capture `<thème>-360x640/NN-<capture>.png`
   (`dark` = Sombre, `light` = Clair), les deux côte à côte dans le scratchpad :

   ```bash
   magick montage figma.png appli.png -tile 2x1 -geometry +16+0 -background '#808080' cote-a-cote.png
   ```

   Juger dans l'ordre : mise en page, espacements, typographie (palier, graisse), couleurs, états
   (fait, désactivé, vide). Les données de démonstration peuvent différer du texte de la maquette :
   ce n'est pas un écart.

3. **Structure Figma** (lecture seule, sur les écrans de la table) : remplissages et contours non
   liés à une variable, textes sans style de texte, instances détachées. Chacun est un écart.

4. **Rapport**, par écran et par thème : écart, où, qui fait foi (tableau ci-dessus), correction
   proposée. Ne rien corriger dans ce mode.

### Extrait d'export (lecture seule)

```js
const hex = (c) => {
  const h = (v) => Math.round(v * 255).toString(16).padStart(2, "0");
  return "#" + h(c.r) + h(c.g) + h(c.b) + (c.a !== undefined && c.a < 0.999 ? h(c.a) : "");
};
const cols = await figma.variables.getLocalVariableCollectionsAsync();
const byId = new Map(cols.map((c) => [c.id, c]));
const resolve = async (variable, modeName, depth = 0) => {
  const col = byId.get(variable.variableCollectionId);
  const mode = col.modes.find((m) => m.name === modeName) ?? col.modes.find((m) => m.modeId === col.defaultModeId);
  const raw = variable.valuesByMode[mode.modeId];
  if (raw && raw.type === "VARIABLE_ALIAS" && depth < 8) {
    const target = await figma.variables.getVariableByIdAsync(raw.id);
    const targetCol = byId.get(target.variableCollectionId);
    const inner = await resolve(target, modeName, depth + 1);
    return { value: inner.value, alias: targetCol.name + "/" + target.name };
  }
  return { value: variable.resolvedType === "COLOR" ? hex(raw) : raw };
};
const collections = [];
for (const col of cols) {
  const variables = [];
  for (const id of col.variableIds) {
    const v = await figma.variables.getVariableByIdAsync(id);
    const values = {};
    for (const m of col.modes) values[m.name] = await resolve(v, m.name);
    variables.push({ name: v.name, type: v.resolvedType, values });
  }
  collections.push({ name: col.name, modes: col.modes.map((m) => m.name), variables });
}
const textStyles = (await figma.getLocalTextStylesAsync()).map((s) => ({
  name: s.name,
  fontFamily: s.fontName.family,
  fontStyle: s.fontName.style,
  fontSize: s.fontSize,
  lineHeight: s.lineHeight.unit === "AUTO" ? "AUTO" : { unit: s.lineHeight.unit, value: s.lineHeight.value },
  letterSpacing: s.letterSpacing,
}));
const out = { collections, textStyles };
const size = JSON.stringify(out).length;
if (size > 60000)
  return { tooLarge: size, collections: collections.map((c) => ({ name: c.name, variables: c.variables.length })) };
return out;
```

`tooLarge` → refaire l'extrait une collection à la fois et assembler le fichier.

## Mode `implementer` (Figma → code)

1. Charger `figma:figma-design-to-code`, puis `get_design_context` sur le cadre de la page
   « Essais ». Sa sortie est une référence, pas du code à coller.
2. Réutiliser : jetons de `style.css` par leurs classes Tailwind (jamais d'hexadécimal ni de px en
   dur pour une couleur, un rayon ou un palier de texte), composants de `app/web/components/`,
   icônes lucide. Un composant Figma nouveau = un fichier Vue nouveau, avec son test.
3. Un jeton manque → l'ajouter d'abord dans `style.css` (test de contraste), puis dans Figma
   (mode `repliquer`), puis dans `design/figma-token-map.json`.
4. Mettre à jour `design/figma-map.json` (écran : route, capture, nœuds des deux thèmes ;
   composant : fichier Vue) et, si l'écran est nouveau, `app/cli/captures.ts`.
5. `pnpm captures --demo`, puis mode `verifier` sur cet écran. Écran validé → le passer en
   `livré` et le promouvoir sur les pages « Écrans — Sombre / Clair » (mode `repliquer`).

## Mode `repliquer` (code → Figma)

Écrit dans Figma : seulement à la demande de l'utilisateur. Charger `figma:figma-use`, plus
`figma:figma-generate-library` (variables, styles, composants) ou `figma:figma-generate-design`
(écrans).

1. **Jetons** : `pnpm figma:diff` donne la liste. Changer la valeur de la **primitive** ; les
   variables de `Couleur` restent des alias, on n'y touche que pour viser une autre primitive.
   Nouvelle couleur = primitive, puis variable dans les deux modes (Sombre, Clair), portées
   (`scopes`) explicites. Styles de texte : taille, interligne en px, graisse.
2. **Composants** : mettre à jour le composant maître (page « Composants »), jamais une instance.
   Tout remplissage, contour, rayon, espacement et texte est lié à une variable ou à un style.
3. **Écrans** : assemblés avec des instances, dans les deux pages (mode Sombre et mode Clair du
   même cadre), largeur 360.
4. Mettre à jour `design/figma-map.json` avec les nouveaux nœuds, puis mode `verifier`.

## Avant de dire qu'un écran est fini

- [ ] `pnpm figma:diff` sans écart.
- [ ] Comparaison côte à côte faite en sombre et en clair, à 360×640.
- [ ] Aucune couleur, aucun rayon, aucun palier de texte en dur dans le code de l'écran.
- [ ] Dans Figma : rien de non lié, aucune instance détachée, composants à jour.
- [ ] `design/figma-map.json` à jour (écran, composants, `status`).
- [ ] Écran présent sur les pages « Écrans — Sombre » et « Écrans — Clair ».
- [ ] `pnpm test && pnpm typecheck && pnpm lint` verts.

## Règles

- Les exports et captures vont dans `data/figma/` et `data/captures/` (gitignorés) ou dans le
  scratchpad ; jamais dans un commit.
- Les maquettes montrent des données de démonstration seulement : aucune séance, aucun programme,
  aucune info santé de l'utilisateur dans Figma.
- Un écart dont on ne sait pas qui fait foi : le rapporter et demander, ne pas trancher seul.
