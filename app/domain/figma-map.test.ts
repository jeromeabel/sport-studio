import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TokenMap } from "./figma-diff.ts";
import { duplicateNodes, FigmaMap } from "./figma-map.ts";
import { extractCodeTokens } from "./figma-tokens.ts";

const root = resolve(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const json = (path: string): unknown => JSON.parse(read(path));

describe("FigmaMap", () => {
  const base = { pages: {}, screens: [], components: [] };

  it("refuse un identifiant de nœud mal formé", () => {
    const screen = {
      name: "Accueil",
      route: "/",
      capture: "accueil-avant",
      figma: { sombre: "12-2", clair: "13:1" },
      status: "livré",
    };
    expect(FigmaMap.safeParse({ ...base, screens: [screen] }).success).toBe(false);
  });

  it("exige une note pour un composant sans fichier Vue", () => {
    const component = { figma: { name: "Pied", node: "6:104", page: "composants" }, vue: null };
    expect(
      FigmaMap.safeParse({ ...base, components: [{ ...component, status: "essai" }] }).success,
    ).toBe(false);
    expect(
      FigmaMap.safeParse({
        ...base,
        components: [{ ...component, status: "essai", note: "à coder" }],
      }).success,
    ).toBe(true);
  });

  it("repère un nœud cité deux fois", () => {
    const map = FigmaMap.parse({
      ...base,
      components: [
        { figma: { name: "A", node: "1:2", page: "composants" }, vue: "a.vue", status: "livré" },
        { figma: { name: "B", node: "1:2", page: "composants" }, vue: "b.vue", status: "livré" },
      ],
    });
    expect(duplicateNodes(map)).toEqual(["1:2"]);
  });
});

describe("design/figma-map.json", () => {
  const map = FigmaMap.parse(json("design/figma-map.json"));
  const captures = read("app/cli/captures.ts");

  it("ne cite chaque nœud Figma qu'une fois", () => {
    expect(duplicateNodes(map)).toEqual([]);
  });

  it("ne cite que des fichiers Vue qui existent", () => {
    const missing = map.components
      .flatMap((c) => (c.vue === null ? [] : [c.vue]))
      .filter((path) => !existsSync(resolve(root, path)));
    expect(missing).toEqual([]);
  });

  it("ne cite que des pages déclarées", () => {
    const unknown = map.components.map((c) => c.figma.page).filter((p) => !(p in map.pages));
    expect(unknown).toEqual([]);
  });

  it("ne cite que des captures que `pnpm captures --demo` écrit", () => {
    const known = (name: string) => {
      if (captures.includes(`shot("${name}"`)) return true;
      if (captures.includes(`withTimer("anneau", "${name}"`)) return true;
      if (captures.includes(`closeParty("${name}")`)) return true;
      const seance = /^seance-(.+)$/.exec(name);
      if (seance) return existsSync(resolve(root, `app/demo/studio/data/seances/${seance[1]}.md`));
      return /^lecteur-\d+$/.test(name);
    };
    expect(map.screens.map((s) => s.capture).filter((c) => !known(c))).toEqual([]);
  });

  it("ne porte pas la clé du fichier Figma", () => {
    expect(read("design/figma-map.json")).not.toMatch(/fileKey|figma\.com/);
  });
});

describe("design/figma-token-map.json", () => {
  const map = TokenMap.parse(json("design/figma-token-map.json"));
  const code = extractCodeTokens(read("app/web/style.css"));

  it("ne cite que des propriétés CSS de style.css", () => {
    const known = new Set([
      ...Object.keys(code.colors),
      ...Object.keys(code.dimensions),
      ...Object.keys(code.other),
    ]);
    const cited = [
      ...map.variables.flatMap((v) => (v.css === undefined ? [] : [v.css].flat())),
      ...Object.keys(map.ignore.code),
    ];
    expect(cited.filter((name) => !known.has(name))).toEqual([]);
  });

  it("ne cite que des tailles de l'échelle `@theme`", () => {
    const cited = map.textStyles.flatMap((s) => (s.text === undefined ? [] : [s.text]));
    expect(cited.filter((key) => !(key in code.text))).toEqual([]);
  });

  it("couvre chaque jeton du code, associé ou ignoré", () => {
    const covered = new Set([
      ...map.variables.flatMap((v) => (v.css === undefined ? [] : [v.css].flat())),
      ...Object.keys(map.ignore.code),
    ]);
    const all = [
      ...Object.keys(code.colors),
      ...Object.keys(code.dimensions),
      ...Object.keys(code.other),
    ];
    expect(all.filter((name) => !covered.has(name))).toEqual([]);
  });
});
