import { expect, test } from "vitest";
import {
  addPosture,
  checkItem,
  estimate,
  parsePending,
  pickPostures,
  postureNumber,
  promptParts,
  syncWithSuivi,
  type PostureItem,
} from "./posture-gen.ts";
import { parseNote } from "./note.ts";

const SUIVI = `# Postures à générer

## Lot 01

### equilibre-danseur

- [ ] 1. \`Danseur\` · \`pnpm exo:image <png> equilibre-danseur --couleur\` · modèle : \`data/travail/postures-modeles/equilibre-danseur-1.png\`

  \`\`\`text
  Recrée la posture de l'image jointe. Posture : debout sur une jambe, vue de profil.
  \`\`\`

### equilibre-demi-lune

- [ ] 1. \`Main sur une chaise\` · \`pnpm exo:image <png> equilibre-demi-lune --couleur\` · modèle : aucune (posture décrite seulement)

  \`\`\`text
  Sans image modèle cette fois. Posture : main sur une chaise, vue de face [sans image modèle].
  \`\`\`

- [x] 2. \`Palier · main au sol\` · \`pnpm exo:image <png> equilibre-demi-lune --posture 2 --couleur\` · modèle : \`data/travail/postures-modeles/equilibre-demi-lune-2.png\` — douteux : case 3

  \`\`\`text
  Recrée la posture de l'image jointe. Posture : main au sol, vue de face.
  \`\`\`
`;

test("lit les postures du suivi, cochées ou non", () => {
  const items = parsePending(SUIVI);
  expect(items).toEqual([
    {
      key: "equilibre-danseur-1",
      line: 7,
      slug: "equilibre-danseur",
      n: 1,
      label: "Danseur",
      model: "data/travail/postures-modeles/equilibre-danseur-1.png",
      posture: "debout sur une jambe, vue de profil.",
      done: false,
    },
    {
      key: "equilibre-demi-lune-1",
      line: 15,
      slug: "equilibre-demi-lune",
      n: 1,
      label: "Main sur une chaise",
      model: null,
      posture: "main sur une chaise, vue de face.",
      done: false,
    },
    {
      key: "equilibre-demi-lune-2",
      line: 21,
      slug: "equilibre-demi-lune",
      n: 2,
      label: "Palier · main au sol",
      model: "data/travail/postures-modeles/equilibre-demi-lune-2.png",
      posture: "main au sol, vue de face.",
      done: true,
    },
  ]);
});

test("coche une ligne, refuse une ligne qui n'est pas la case attendue", () => {
  const out = checkItem(SUIVI, 7);
  expect(out.split("\n")[6]).toMatch(/^- \[x\] 1\. `Danseur`/);
  expect(() => checkItem(SUIVI, 8)).toThrow(/ligne 8/);
});

test("prompt : style en 1re image, modèle en 2e seulement s'il existe, posture en dernier", () => {
  const [withModel, without] = parsePending(SUIVI);
  const a = promptParts(withModel!);
  expect(a.map((p) => p.kind)).toEqual(["text", "style", "text", "model", "text"]);
  expect(a.at(-1)).toEqual({
    kind: "text",
    text: "Posture : debout sur une jambe, vue de profil.",
  });
  const b = promptParts(without!);
  expect(b.map((p) => p.kind)).toEqual(["text", "style", "text"]);
  expect(JSON.stringify(b)).not.toMatch(/transparent/);
});

test("numéro de posture d'après le nom d'image", () => {
  expect(postureNumber("renfo-pompe.png", "renfo-pompe")).toBe(1);
  expect(postureNumber("renfo-pompe-3.png", "renfo-pompe")).toBe(3);
});

const NOTE = `---
name: Demi-lune
type: equilibre
postures: []
private: true
---
- Hanche ouverte
`;

test("ajoute une posture à une note vide, puis range par numéro", () => {
  const one = addPosture(NOTE, "equilibre-demi-lune", "equilibre-demi-lune-2.png", "Main au sol");
  const two = addPosture(one, "equilibre-demi-lune", "equilibre-demi-lune.png", "Chaise");
  expect(parseNote(two).data.postures).toEqual([
    { image: "equilibre-demi-lune.png", label: "Chaise" },
    { image: "equilibre-demi-lune-2.png", label: "Main au sol" },
  ]);
  expect(two).toContain("  - { image: equilibre-demi-lune.png, label: Chaise }");
  expect(parseNote(two).body).toBe("- Hanche ouverte\n");
});

test("posture déjà listée : libellé gardé, rien de doublé", () => {
  const one = addPosture(NOTE, "equilibre-demi-lune", "equilibre-demi-lune.png", "Chaise");
  expect(addPosture(one, "equilibre-demi-lune", "equilibre-demi-lune.png", "Autre")).toBe(one);
});

test("coût estimé : lot moitié prix", () => {
  expect(estimate("lite", 10, false)).toBeCloseTo(0.336);
  expect(estimate("lite", 10, true)).toBeCloseTo(0.168);
  expect(estimate("flash", 2, false)).toBeCloseTo(0.134);
});

test("une case retirée (- [-]) n'est plus une posture du suivi", () => {
  const md = SUIVI.replace("- [ ] 1. `Danseur`", "- [-] 1. `Danseur`");
  expect(parsePending(md).map((i) => i.key)).toEqual([
    "equilibre-demi-lune-1",
    "equilibre-demi-lune-2",
  ]);
});

test("lot resynchronisé sur le suivi : texte, label et modèle à jour ; retirée ou cochée → à part", () => {
  const [danseur, demiLune1, demiLune2] = parsePending(SUIVI);
  const old = (i: typeof danseur) => ({
    ...i!,
    posture: "ancien texte",
    model: null,
    etat: "rejetee",
  });
  const edited = parsePending(
    SUIVI.replace(
      "debout sur une jambe, vue de profil.",
      "debout sur une jambe, vue de trois quarts.",
    ).replace("- [ ] 1. `Main sur une chaise`", "- [-] 1. `Main sur une chaise`"),
  );
  const { keep, retired } = syncWithSuivi([old(danseur), old(demiLune1), old(demiLune2)], edited);
  expect(keep).toEqual([
    {
      ...danseur,
      posture: "debout sur une jambe, vue de trois quarts.",
      etat: "rejetee",
    },
  ]);
  expect(retired.map((i) => i.key)).toEqual(["equilibre-demi-lune-1", "equilibre-demi-lune-2"]);
});

const posture = (key: string, done = false): PostureItem => ({
  key,
  line: 1,
  slug: key.replace(/-\d+$/, ""),
  n: 1,
  label: key,
  model: null,
  posture: "Debout.",
  done,
});

test("pickPostures : clés demandées, dans l'ordre donné, sans doublon", () => {
  const pending = [posture("a-1"), posture("b-1"), posture("c-1")];
  const keys = pickPostures(pending, ["c-1", "a-1", "c-1"], new Set()).map((p) => p.key);
  expect(keys).toEqual(["c-1", "a-1"]);
});

test("pickPostures : une clé cochée puis rouverte reste prenable", () => {
  expect(pickPostures([posture("a-1", true), posture("a-1")], ["a-1"], new Set())).toHaveLength(1);
});

test("pickPostures : inconnue, cochée ou en attente → toutes les erreurs d'un coup", () => {
  const pending = [posture("a-1"), posture("b-1", true)];
  expect(() => pickPostures(pending, ["a-1", "b-1", "z-1"], new Set(["a-1"]))).toThrow(
    "a-1 : en attente dans un lot envoyé (suivre d'abord)\nb-1 : déjà cochée\nz-1 : absente du suivi",
  );
});
