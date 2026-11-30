import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Lit style.css : les valeurs de palette ne sont jamais dupliquées ici.
const css = readFileSync(new URL("./style.css", import.meta.url), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

type Tokens = Record<string, string>;

/** Toutes les règles `sélecteur { déclarations }` (aussi dans @media), par sélecteur normalisé. */
function rules(): { selector: string; inMedia: boolean; tokens: Tokens }[] {
  const out: { selector: string; inMedia: boolean; tokens: Tokens }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const selector = m[1]!.split(";").pop()!.trim().replace(/\s+/g, " ");
    if (!selector.startsWith(":root")) continue;
    const before = css.slice(0, m.index);
    const inMedia = /@media[^{]*\{\s*$/.test(before);
    const tokens: Tokens = {};
    for (const d of m[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) tokens[d[1]!] = d[2]!.trim();
    out.push({ selector, inMedia, tokens });
  }
  return out;
}

const all = rules();
const block = (selector: string): Tokens => {
  const found = all.find((r) => r.selector === selector && !r.inMedia);
  if (!found) throw new Error(`bloc absent : ${selector}`);
  return found.tokens;
};

const modes = { dark: [":root"], light: [":root", ':root[data-mode="light"]'] } as const;

/** Jetons résolus : on superpose les blocs dans l'ordre de la cascade. */
function resolve(mode: "dark" | "light"): Tokens {
  return Object.assign({}, ...modes[mode].map(block));
}

function lum(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`jeton absent ou non hexadécimal : ${hex}`);
  const c = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
/** Teinte HSL en degrés (0-360). */
function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
/** Écart de teinte le plus court sur le cercle, en degrés. */
function hueGap(a: string, b: string): number {
  const d = Math.abs(hue(a) - hue(b));
  return Math.min(d, 360 - d);
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe.each(["dark", "light"] as const)("%s", (mode) => {
  // Proxy : un jeton manquant échoue avec son nom, pas avec un `undefined` obscur.
  const raw = resolve(mode);
  const t = new Proxy(raw, {
    get(target, key: string) {
      const v = target[key];
      if (v === undefined) throw new Error(`jeton ${key} non défini (${mode})`);
      return v;
    },
  });
  const label = mode === "dark" ? "sombre" : "clair";

  it(`${label} : texte ≥ 7:1 sur fond et surface`, () => {
    for (const fg of ["--foreground", "--muted-foreground"])
      for (const bg of ["--background", "--surface"])
        expect(ratio(t[fg]!, t[bg]!), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(7);
  });
  it(`${label} : texte sur accent ≥ 7:1`, () => {
    expect(ratio(t["--accent-foreground"]!, t["--accent"]!)).toBeGreaterThanOrEqual(7);
  });
  it(`${label} : fonds d'état ≥ 12:1 (minuteur au soleil)`, () => {
    for (const s of ["--state-work", "--state-rest", "--state-prep"]) {
      expect(ratio(t["--foreground"]!, t[s]!), `foreground sur ${s}`).toBeGreaterThanOrEqual(12);
      expect(ratio(t["--player-muted"]!, t[s]!), `player-muted sur ${s}`).toBeGreaterThanOrEqual(7);
    }
  });
  it(`${label} : anneau ≥ 3:1`, () => {
    expect(ratio(t["--timer-ring"]!, t["--background"]!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t["--ring"]!, t["--background"]!)).toBeGreaterThanOrEqual(3);
    expect(t["--timer-ring-track"]).toBeTruthy();
  });
  it(`${label} : caution ≥ 7:1 et distincte de l'accent`, () => {
    expect(ratio(t["--state-caution"]!, t["--background"]!)).toBeGreaterThanOrEqual(7);
    // Métrique : écart de teinte HSL >= 25° (cercle). Deux couleurs de même teinte mais de clarté
    // différente se confondent encore pour un oeil fatigué ; l'écart de teinte les sépare vraiment.
    expect(hueGap(t["--state-caution"]!, t["--accent"]!)).toBeGreaterThanOrEqual(25);
  });
});

describe("cascade", () => {
  it("sombre et clair définissent les mêmes jetons", () => {
    expect(Object.keys(resolve("light")).sort()).toEqual(Object.keys(resolve("dark")).sort());
  });
  it("le clair automatique (prefers-color-scheme) = le clair forcé", () => {
    const auto = all.find((r) => r.inMedia && r.selector === ':root:not([data-mode="dark"])');
    expect(auto?.tokens).toEqual(block(':root[data-mode="light"]'));
  });
  it("aucun autre thème", () => {
    expect(all.filter((r) => r.selector.includes("data-theme"))).toEqual([]);
  });
});
