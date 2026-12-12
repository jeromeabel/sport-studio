/**
 * Jetons du code, lus dans `app/web/style.css` (la source de vérité), sous une forme comparable aux
 * variables et styles de texte Figma : couleurs en hexadécimal sRGB par mode, longueurs en px,
 * échelle de texte en px. Fonctions pures ; la lecture du fichier est dans `app/cli/`.
 */

export const ROOT_PX = 16;

export type ModeColors = { dark: string; light: string };
export type TextToken = { fontSize: number; lineHeight: number };
export type CodeTokens = {
  rootPx: number;
  /** `--background` → hexadécimal par mode (`#rrggbb`, ou `#rrggbbaa` si transparence). */
  colors: Record<string, ModeColors>;
  /** `--radius` → px. */
  dimensions: Record<string, number>;
  /** `sm`, `base`, `lg`, `xl`, `timer` (bloc `@theme`) → taille et interligne en px. */
  text: Record<string, TextToken>;
  /** Première famille de `--font-sans`. */
  fontFamily: string | null;
  /** Le reste (durées, courbes) tel quel : hors Figma. */
  other: Record<string, string>;
};

const hex2 = (v: number) =>
  Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16)
    .padStart(2, "0");

const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** OKLCH → `#rrggbb` sRGB (Björn Ottosson), borné au gamut ; alpha < 1 → `#rrggbbaa`. */
export function oklchToHex(l: number, c: number, h: number, alpha = 1): string {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return `#${rgb.map((v) => hex2(gamma(Math.max(0, v)))).join("")}${alpha < 1 ? hex2(alpha) : ""}`;
}

/** Valeur CSS de couleur (`oklch(L C H [/ A])`, `#rgb`, `#rrggbb`, `#rrggbbaa`) → hexadécimal, sinon `null`. */
export function cssColorToHex(value: string): string | null {
  const v = value.trim().toLowerCase();
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?)\s*)?\)$/.exec(v);
  if (m) {
    const alpha = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1);
    return oklchToHex(Number(m[1]), Number(m[2]), Number(m[3]), alpha);
  }
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${[...v.slice(1)].map((ch) => ch + ch).join("")}`;
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v)) return v;
  return null;
}

/** `1rem`, `0.875rem`, `3px` → px ; sinon `null`. */
export function cssLengthToPx(value: string): number | null {
  const m = /^([\d.]+)(rem|px)$/.exec(value.trim());
  if (!m) return null;
  return round(Number(m[1]) * (m[2] === "rem" ? ROOT_PX : 1));
}

const round = (n: number) => Math.round(n * 1000) / 1000;

type Decls = Record<string, string>;

const decls = (body: string): Decls => {
  const out: Decls = {};
  for (const d of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[d[1]!] = d[2]!.trim();
  return out;
};

/** Blocs `:root…` hors `@media`, par sélecteur (comme `style.contrast.test.ts`). */
function rootBlocks(css: string): Map<string, Decls> {
  const out = new Map<string, Decls>();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1]!.split(";").pop()!.trim().replace(/\s+/g, " ");
    if (!selector.startsWith(":root")) continue;
    if (/@media[^{]*\{\s*$/.test(css.slice(0, m.index))) continue;
    out.set(selector, { ...out.get(selector), ...decls(m[2]!) });
  }
  return out;
}

/** Extrait les jetons de `style.css`. Lève une erreur claire si un bloc attendu manque. */
export function extractCodeTokens(source: string): CodeTokens {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = rootBlocks(css);
  const dark = blocks.get(":root");
  const lightOnly = blocks.get(':root[data-mode="light"]');
  if (!dark) throw new Error("style.css : bloc `:root` absent");
  if (!lightOnly) throw new Error('style.css : bloc `:root[data-mode="light"]` absent');
  const light = { ...dark, ...lightOnly };

  const tokens: CodeTokens = {
    rootPx: ROOT_PX,
    colors: {},
    dimensions: {},
    text: {},
    fontFamily: null,
    other: {},
  };

  for (const [name, value] of Object.entries(dark)) {
    const d = cssColorToHex(value);
    if (d) {
      const l = cssColorToHex(light[name]!);
      if (!l) throw new Error(`style.css : ${name} n'est pas une couleur en clair`);
      tokens.colors[name] = { dark: d, light: l };
      continue;
    }
    const px = cssLengthToPx(value);
    if (px !== null) tokens.dimensions[name] = px;
    else tokens.other[name] = value;
  }

  const theme = /@theme\s*\{([^{}]*)\}/.exec(css)?.[1] ?? "";
  const themeDecls = decls(theme);
  for (const [name, value] of Object.entries(themeDecls)) {
    const m = /^--text-([\w]+)$/.exec(name);
    if (!m) continue;
    const fontSize = cssLengthToPx(value);
    const ratio = Number(themeDecls[`${name}--line-height`]);
    if (fontSize === null || !Number.isFinite(ratio))
      throw new Error(`style.css : ${name} sans taille ou sans interligne lisible`);
    tokens.text[m[1]!] = { fontSize, lineHeight: round(fontSize * ratio) };
  }

  const font = /--font-sans\s*:\s*([^;]+);/.exec(css)?.[1];
  if (font)
    tokens.fontFamily = font
      .split(",")[0]!
      .trim()
      .replace(/^["']|["']$/g, "");

  return tokens;
}
