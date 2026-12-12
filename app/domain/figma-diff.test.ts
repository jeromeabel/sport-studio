import { describe, expect, it } from "vitest";
import {
  colorDistance,
  diffTokens,
  FigmaExport,
  fontStyleWeight,
  formatGaps,
  TokenMap,
} from "./figma-diff.ts";
import type { CodeTokens } from "./figma-tokens.ts";

const code = (): CodeTokens => ({
  rootPx: 16,
  colors: {
    "--background": { dark: "#120f0c", light: "#f9f6f2" },
    "--accent": { dark: "#f4a25c", light: "#873c14" },
    "--ring": { dark: "#f4a25c", light: "#873c14" },
  },
  dimensions: { "--radius": 16 },
  text: { base: { fontSize: 16, lineHeight: 24 } },
  fontFamily: "Atkinson Hyperlegible Next Variable",
  other: { "--duration-fast": "120ms" },
});

const figma = () =>
  FigmaExport.parse({
    collections: [
      {
        name: "Primitives",
        modes: ["Valeur"],
        variables: [
          { name: "terre/fond", type: "COLOR", values: { Valeur: { value: "#120f0c" } } },
          { name: "papier/fond", type: "COLOR", values: { Valeur: { value: "#f9f6f2" } } },
          { name: "abricot/500", type: "COLOR", values: { Valeur: { value: "#f4a25c" } } },
          { name: "rouille/500", type: "COLOR", values: { Valeur: { value: "#873c14" } } },
        ],
      },
      {
        name: "Couleur",
        modes: ["Sombre", "Clair"],
        variables: [
          {
            name: "bg/background",
            type: "COLOR",
            values: {
              Sombre: { value: "#120f0c", alias: "Primitives/terre/fond" },
              Clair: { value: "#f9f6f2", alias: "Primitives/papier/fond" },
            },
          },
          {
            name: "accent/default",
            type: "COLOR",
            values: {
              Sombre: { value: "#f4a25c", alias: "Primitives/abricot/500" },
              Clair: { value: "#873c14", alias: "Primitives/rouille/500" },
            },
          },
        ],
      },
      {
        name: "Dimension",
        modes: ["Valeur"],
        variables: [
          { name: "radius/md", type: "FLOAT", values: { Valeur: { value: 16 } } },
          { name: "space/2", type: "FLOAT", values: { Valeur: { value: 8 } } },
        ],
      },
    ],
    textStyles: [
      {
        name: "Body",
        fontFamily: "Atkinson Hyperlegible Next",
        fontStyle: "Regular",
        fontSize: 16,
        lineHeight: { unit: "PIXELS", value: 24 },
      },
    ],
  });

const map = () =>
  TokenMap.parse({
    modes: { dark: "Sombre", light: "Clair" },
    aliasOnly: ["Couleur"],
    variables: [
      { figma: "Couleur/bg/background", css: "--background" },
      { figma: "Couleur/accent/default", css: ["--accent", "--ring"] },
      { figma: "Dimension/radius/md", css: "--radius" },
      { figma: "Dimension/space/2", value: 8, note: "pas Tailwind 2" },
    ],
    textStyles: [{ figma: "Body", text: "base", weight: 400 }],
    ignore: { code: { "--duration-fast": "mouvement, hors Figma" } },
  });

describe("couleurs et graisses", () => {
  it("mesure le plus grand écart par canal, alpha compris", () => {
    expect(colorDistance("#1c1915", "#1d1915")).toBe(1);
    expect(colorDistance("#000000", "#00000099")).toBe(0x66);
    expect(colorDistance("#zzz", "#000000")).toBeNull();
  });

  it("lit la graisse dans le nom du style de police", () => {
    expect(fontStyleWeight("Regular")).toBe(400);
    expect(fontStyleWeight("SemiBold")).toBe(600);
    expect(fontStyleWeight("Semi Bold")).toBe(600);
    expect(fontStyleWeight("Bold Italic")).toBe(700);
    expect(fontStyleWeight("Italic")).toBe(400);
    expect(fontStyleWeight("Bizarre")).toBeNull();
  });
});

describe("diffTokens", () => {
  it("ne trouve rien quand tout concorde", () => {
    const gaps = diffTokens(code(), figma(), map());
    expect(gaps).toEqual([]);
    expect(formatGaps(gaps)).toEqual(["Jetons : aucun écart entre le code et Figma."]);
  });

  it("tolère un écart d'arrondi d'un cran, pas plus", () => {
    const c = code();
    c.colors["--background"]!.dark = "#130f0c";
    expect(diffTokens(c, figma(), map())).toEqual([]);
    c.colors["--background"]!.dark = "#150f0c";
    expect(diffTokens(c, figma(), map())).toEqual([
      {
        kind: "valeur",
        token: "--background",
        figma: "Couleur/bg/background",
        mode: "Sombre",
        code: "#150f0c",
        actual: "#120f0c",
      },
    ]);
    expect(diffTokens(c, figma(), map(), { colorTolerance: 3 })).toEqual([]);
  });

  it("signale chaque propriété CSS d'une même variable", () => {
    const c = code();
    c.colors["--ring"]!.light = "#000000";
    const gaps = diffTokens(c, figma(), map());
    expect(gaps.map((g) => [g.token, g.mode])).toEqual([["--ring", "Clair"]]);
  });

  it("signale une longueur et une valeur fixe différentes", () => {
    const f = figma();
    f.collections[2]!.variables[0]!.values.Valeur!.value = 12;
    f.collections[2]!.variables[1]!.values.Valeur!.value = 10;
    const gaps = diffTokens(code(), f, map());
    expect(gaps.map((g) => [g.kind, g.figma, g.code, g.actual])).toEqual([
      ["valeur", "Dimension/radius/md", "16 px", "12"],
      ["valeur", "Dimension/space/2", "8 px", "10"],
    ]);
  });

  it("signale ce qui manque d'un côté ou de l'autre", () => {
    const m = map();
    m.variables.push({ figma: "Couleur/text/foreground", css: "--foreground" });
    m.variables.push({ figma: "Couleur/bg/background", css: "--disparu" });
    const gaps = diffTokens(code(), figma(), m);
    expect(gaps.map((g) => [g.kind, g.token])).toEqual([
      ["absent de Figma", "--foreground"],
      ["absent du code", "--disparu"],
    ]);
  });

  it("signale ce que la table ne couvre pas", () => {
    const c = code();
    c.colors["--nouveau"] = { dark: "#000000", light: "#ffffff" };
    c.text.xl = { fontSize: 28, lineHeight: 33.6 };
    const f = figma();
    f.collections[2]!.variables.push({
      name: "size/icon",
      type: "FLOAT",
      values: { Valeur: { value: 24 } },
    });
    f.textStyles.push({
      name: "Caption",
      fontFamily: "Atkinson Hyperlegible Next",
      fontStyle: "Regular",
      fontSize: 12,
      lineHeight: { unit: "PIXELS", value: 16 },
    });
    const gaps = diffTokens(c, f, map());
    expect(gaps.map((g) => [g.kind, g.token])).toEqual([
      ["non associé (code)", "--nouveau"],
      ["non associé (code)", "--text-xl"],
      ["non associé (Figma)", "Dimension/size/icon"],
      ["non associé (Figma)", "Caption"],
    ]);
  });

  it("ne réclame pas une primitive visée par un alias, mais une primitive orpheline oui", () => {
    const f = figma();
    f.collections[0]!.variables.push({
      name: "orpheline",
      type: "COLOR",
      values: { Valeur: { value: "#123456" } },
    });
    expect(diffTokens(code(), f, map()).map((g) => g.token)).toEqual(["Primitives/orpheline"]);
  });

  it("refuse une couleur sémantique sans alias", () => {
    const f = figma();
    delete f.collections[1]!.variables[0]!.values.Sombre!.alias;
    // La primitive n'est plus visée : elle ressort aussi, orpheline.
    expect(diffTokens(code(), f, map())).toEqual([
      { kind: "sans alias", token: "Couleur/bg/background", mode: "Sombre" },
      {
        kind: "non associé (Figma)",
        token: "Primitives/terre/fond",
        figma: "Primitives/terre/fond",
      },
    ]);
  });

  it("compare taille, interligne, graisse et famille d'un style de texte", () => {
    const f = figma();
    f.textStyles[0] = {
      name: "Body",
      fontFamily: "Inter",
      fontStyle: "Bold",
      fontSize: 16,
      lineHeight: { unit: "PERCENT", value: 150 },
    };
    const gaps = diffTokens(code(), f, map());
    expect(gaps.map((g) => [g.token, g.code, g.actual])).toEqual([
      ["--text-base", "16 px / 24 px / 400", "16 px / 24 px / 700"],
      ["--font-sans", "Atkinson Hyperlegible Next Variable", "Inter"],
    ]);
    f.textStyles[0]!.lineHeight = "AUTO";
    expect(diffTokens(code(), f, map())[0]!.actual).toBe("16 px / auto / 700");
  });

  it("met les écarts en tableau", () => {
    const c = code();
    c.colors["--background"]!.dark = "#000000";
    const lines = formatGaps(diffTokens(c, figma(), map()));
    expect(lines[0]).toBe("Jetons : 1 écart entre le code et Figma.");
    expect(lines.at(-1)).toBe(
      "| valeur | --background | Couleur/bg/background | Sombre | #000000 | #120f0c |",
    );
  });
});

describe("TokenMap", () => {
  it("exige `css` ou `value`, pas les deux ni aucun", () => {
    const base = { modes: { dark: "Sombre", light: "Clair" }, textStyles: [] };
    expect(TokenMap.safeParse({ ...base, variables: [{ figma: "A/b" }] }).success).toBe(false);
    expect(
      TokenMap.safeParse({ ...base, variables: [{ figma: "A/b", css: "--a", value: 1 }] }).success,
    ).toBe(false);
  });
});
