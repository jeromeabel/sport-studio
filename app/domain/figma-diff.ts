/**
 * Écarts entre les jetons du code (`figma-tokens.ts`) et un export Figma (variables par collection
 * et par mode, alias résolus, styles de texte : forme produite par l'extrait `use_figma` du skill
 * `figma`), à travers la table `design/figma-token-map.json`. Le code fait foi : un écart se
 * corrige dans Figma, sauf décision contraire.
 */
import { z } from "zod";
import type { CodeTokens } from "./figma-tokens.ts";

const FigmaValue = z.object({
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  /** `Collection/nom` de la variable visée, si la valeur est un alias. */
  alias: z.string().optional(),
});

export const FigmaExport = z.object({
  collections: z.array(
    z.object({
      name: z.string(),
      modes: z.array(z.string()),
      variables: z.array(
        z.object({
          name: z.string(),
          type: z.string(),
          values: z.record(z.string(), FigmaValue),
        }),
      ),
    }),
  ),
  textStyles: z.array(
    z.object({
      name: z.string(),
      fontFamily: z.string(),
      fontStyle: z.string(),
      fontSize: z.number(),
      lineHeight: z.union([
        z.literal("AUTO"),
        z.object({ unit: z.enum(["PIXELS", "PERCENT"]), value: z.number() }),
      ]),
    }),
  ),
});
export type FigmaExport = z.infer<typeof FigmaExport>;

const cssNames = z.union([z.string(), z.array(z.string()).min(1)]);

export const TokenMap = z
  .object({
    /** Nom du mode Figma pour chaque mode du code. */
    modes: z.object({ dark: z.string(), light: z.string() }),
    /** Collections dont chaque valeur doit être un alias (jamais une valeur brute). */
    aliasOnly: z.array(z.string()).default([]),
    variables: z.array(
      z
        .object({
          /** `Collection/nom/de/variable`. */
          figma: z.string(),
          /** Propriété(s) CSS de `style.css` qui doivent valoir cette variable. */
          css: cssNames.optional(),
          /** Valeur fixe en px, pour une convention sans propriété CSS (pas Tailwind, cible 48 px). */
          value: z.number().optional(),
          note: z.string().optional(),
        })
        .strict()
        .refine((v) => (v.css === undefined) !== (v.value === undefined), {
          message: "`css` ou `value`, l'un des deux",
        }),
    ),
    textStyles: z.array(
      z
        .object({
          /** Nom du style de texte Figma. */
          figma: z.string(),
          /** Clé de l'échelle `@theme` (`--text-<clé>`). */
          text: z.string().optional(),
          /** Taille et interligne fixes en px, pour un style hors `@theme`. */
          value: z.object({ fontSize: z.number(), lineHeight: z.number() }).optional(),
          weight: z.number(),
          note: z.string().optional(),
        })
        .strict()
        .refine((v) => (v.text === undefined) !== (v.value === undefined), {
          message: "`text` ou `value`, l'un des deux",
        }),
    ),
    /** Jetons volontairement hors comparaison, avec la raison. */
    ignore: z
      .object({
        code: z.record(z.string(), z.string()).default({}),
        figma: z.record(z.string(), z.string()).default({}),
      })
      .default({ code: {}, figma: {} }),
  })
  .strict();
export type TokenMap = z.infer<typeof TokenMap>;

export type GapKind =
  | "valeur"
  | "absent de Figma"
  | "absent du code"
  | "non associé (code)"
  | "non associé (Figma)"
  | "sans alias";

export type Gap = {
  kind: GapKind;
  /** Nom côté code (`--accent`, `text-xl`) ou côté Figma si le code n'a rien. */
  token: string;
  figma?: string;
  mode?: string;
  code?: string;
  actual?: string;
};

export type DiffOptions = {
  /** Écart admis par canal de couleur (0-255), pour l'arrondi OKLCH → sRGB. */
  colorTolerance?: number;
  /** Écart admis sur une longueur en px. */
  pxTolerance?: number;
};

const WEIGHTS: Record<string, number> = {
  thin: 100,
  extralight: 200,
  light: 300,
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};

/** « Semi Bold », « SemiBold », « Bold Italic » → graisse numérique, sinon `null`. */
export function fontStyleWeight(style: string): number | null {
  const key = style
    .toLowerCase()
    .replace(/italic/g, "")
    .replace(/[\s-]/g, "");
  return WEIGHTS[key === "" ? "regular" : key] ?? null;
}

const channels = (hex: string): number[] | null => {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex);
  if (!m) return null;
  const h = m[1]! + (m[2] ?? "ff");
  return [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16));
};

/** Plus grand écart par canal (r, g, b, alpha) entre deux hexadécimaux ; `null` si illisible. */
export function colorDistance(a: string, b: string): number | null {
  const ca = channels(a);
  const cb = channels(b);
  if (!ca || !cb) return null;
  return Math.max(...ca.map((v, i) => Math.abs(v - cb[i]!)));
}

const familyKey = (f: string) =>
  f
    .replace(/\s+Variable$/i, "")
    .trim()
    .toLowerCase();
const px = (n: number) => `${Math.round(n * 100) / 100} px`;

export function diffTokens(
  code: CodeTokens,
  figma: FigmaExport,
  map: TokenMap,
  options: DiffOptions = {},
): Gap[] {
  const colorTolerance = options.colorTolerance ?? 1;
  const pxTolerance = options.pxTolerance ?? 0.05;
  const gaps: Gap[] = [];

  type FigmaVar = FigmaExport["collections"][number]["variables"][number];
  const vars = new Map<string, { variable: FigmaVar; modes: string[] }>();
  const aliased = new Set<string>();
  for (const c of figma.collections)
    for (const v of c.variables) {
      vars.set(`${c.name}/${v.name}`, { variable: v, modes: c.modes });
      for (const [mode, val] of Object.entries(v.values)) {
        if (val.alias) aliased.add(val.alias);
        else if (map.aliasOnly.includes(c.name))
          gaps.push({ kind: "sans alias", token: `${c.name}/${v.name}`, mode });
      }
    }

  const usedCode = new Set<string>();
  const usedFigma = new Set<string>();

  for (const entry of map.variables) {
    const found = vars.get(entry.figma);
    const names = entry.css === undefined ? [] : [entry.css].flat();
    for (const n of names) usedCode.add(n);
    if (!found) {
      gaps.push({
        kind: "absent de Figma",
        token: names.join(", ") || entry.figma,
        figma: entry.figma,
      });
      continue;
    }
    usedFigma.add(entry.figma);
    const { variable, modes } = found;
    const single = variable.values[modes[0]!]?.value;

    if (entry.value !== undefined) {
      if (typeof single !== "number" || Math.abs(single - entry.value) > pxTolerance)
        gaps.push({
          kind: "valeur",
          token: entry.note ?? entry.figma,
          figma: entry.figma,
          code: px(entry.value),
          actual: String(single),
        });
      continue;
    }

    for (const name of names) {
      const color = code.colors[name];
      const dimension = code.dimensions[name];
      if (color) {
        for (const mode of ["dark", "light"] as const) {
          const modeName = map.modes[mode];
          // Collection à un seul mode (primitive visée en direct) : la même valeur pour les deux.
          const actual = (variable.values[modeName] ?? variable.values[modes[0]!])?.value;
          const d = typeof actual === "string" ? colorDistance(color[mode], actual) : null;
          if (d === null || d > colorTolerance)
            gaps.push({
              kind: "valeur",
              token: name,
              figma: entry.figma,
              mode: modeName,
              code: color[mode],
              actual: String(actual),
            });
        }
      } else if (dimension !== undefined) {
        if (typeof single !== "number" || Math.abs(single - dimension) > pxTolerance)
          gaps.push({
            kind: "valeur",
            token: name,
            figma: entry.figma,
            code: px(dimension),
            actual: String(single),
          });
      } else {
        gaps.push({ kind: "absent du code", token: name, figma: entry.figma });
      }
    }
  }

  const styles = new Map(figma.textStyles.map((s) => [s.name, s]));
  const usedText = new Set<string>();
  const usedStyles = new Set<string>();
  for (const entry of map.textStyles) {
    const token = entry.text === undefined ? entry.figma : `--text-${entry.text}`;
    if (entry.text !== undefined) usedText.add(entry.text);
    const expected = entry.value ?? (entry.text === undefined ? undefined : code.text[entry.text]);
    if (!expected) {
      gaps.push({ kind: "absent du code", token, figma: entry.figma });
      continue;
    }
    const style = styles.get(entry.figma);
    if (!style) {
      gaps.push({ kind: "absent de Figma", token, figma: entry.figma });
      continue;
    }
    usedStyles.add(entry.figma);
    const lineHeight =
      style.lineHeight === "AUTO"
        ? null
        : style.lineHeight.unit === "PIXELS"
          ? style.lineHeight.value
          : (style.fontSize * style.lineHeight.value) / 100;
    const weight = fontStyleWeight(style.fontStyle);
    const want = `${px(expected.fontSize)} / ${px(expected.lineHeight)} / ${entry.weight}`;
    const got = `${px(style.fontSize)} / ${lineHeight === null ? "auto" : px(lineHeight)} / ${weight ?? style.fontStyle}`;
    const ok =
      Math.abs(style.fontSize - expected.fontSize) <= pxTolerance &&
      lineHeight !== null &&
      Math.abs(lineHeight - expected.lineHeight) <= pxTolerance &&
      weight === entry.weight;
    if (!ok) gaps.push({ kind: "valeur", token, figma: entry.figma, code: want, actual: got });
    if (code.fontFamily && familyKey(style.fontFamily) !== familyKey(code.fontFamily))
      gaps.push({
        kind: "valeur",
        token: "--font-sans",
        figma: entry.figma,
        code: code.fontFamily,
        actual: style.fontFamily,
      });
  }

  const codeNames = [
    ...Object.keys(code.colors),
    ...Object.keys(code.dimensions),
    ...Object.keys(code.other),
  ];
  for (const name of codeNames)
    if (!usedCode.has(name) && !(name in map.ignore.code))
      gaps.push({ kind: "non associé (code)", token: name });
  for (const key of Object.keys(code.text))
    if (!usedText.has(key) && !(`--text-${key}` in map.ignore.code))
      gaps.push({ kind: "non associé (code)", token: `--text-${key}` });

  for (const path of vars.keys())
    if (!usedFigma.has(path) && !aliased.has(path) && !(path in map.ignore.figma))
      gaps.push({ kind: "non associé (Figma)", token: path, figma: path });
  for (const name of styles.keys())
    if (!usedStyles.has(name) && !(name in map.ignore.figma))
      gaps.push({ kind: "non associé (Figma)", token: name, figma: name });

  return gaps;
}

/** Tableau Markdown des écarts, ou une ligne « aucun écart ». */
export function formatGaps(gaps: Gap[]): string[] {
  if (gaps.length === 0) return ["Jetons : aucun écart entre le code et Figma."];
  const cell = (s: string | undefined) => (s === undefined || s === "" ? "—" : s);
  return [
    `Jetons : ${gaps.length} écart${gaps.length > 1 ? "s" : ""} entre le code et Figma.`,
    "",
    "| Écart | Code | Figma | Mode | Valeur du code | Valeur Figma |",
    "| --- | --- | --- | --- | --- | --- |",
    ...gaps.map(
      (g) =>
        `| ${g.kind} | ${cell(g.figma === g.token ? undefined : g.token)} | ${cell(g.figma)} | ${cell(g.mode)} | ${cell(g.code)} | ${cell(g.actual)} |`,
    ),
  ];
}
