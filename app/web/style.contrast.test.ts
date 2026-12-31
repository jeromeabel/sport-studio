import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Lit style.css : les valeurs de palette ne sont jamais dupliquées ici.
const source = readFileSync(new URL("./style.css", import.meta.url), "utf8");
const css = source.replace(/\/\*[\s\S]*?\*\//g, "");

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

type Oklch = { l: number; c: number; h: number };

/** `oklch(L C H)` (sans alpha) ou `#rrggbb` → OKLCH. */
function parse(value: string): Oklch {
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
  if (m) return { l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) };
  if (/^#[0-9a-f]{6}$/i.test(value)) {
    const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(value.slice(i, i + 2), 16) / 255)) as [
      number,
      number,
      number,
    ];
    // sRGB linéaire → OKLab (Björn Ottosson).
    const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
    const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
    const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
    return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
  }
  throw new Error(`jeton absent ou ni OKLCH ni hexadécimal : ${value}`);
}
function toLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
/** OKLCH → sRGB linéaire, borné à [0, 1] (les valeurs du thème restent dans sRGB). */
function linearRgb({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return [
    clamp(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    clamp(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    clamp(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}
function lum(value: string): number {
  const [r, g, b] = linearRgb(parse(value));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Couleur posée à `alpha` sur un fond (mélange en sRGB, comme `color-mix(in srgb)`). */
function mix(color: string, bg: string, alpha: number): string {
  const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  const [c, b] = [color, bg].map((v) => linearRgb(parse(v)).map(gamma)) as [number[], number[]];
  const hex = c
    .map((v, i) => Math.round((v * alpha + b[i]! * (1 - alpha)) * 255))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}
/** Contraste d'une couleur sur elle-même posée à `alpha` sur un fond. */
const tintRatio = (color: string, bg: string, alpha: number): number =>
  ratio(color, mix(color, bg, alpha));
function ratio(a: string, b: string): number {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}
/** Écart de teinte OKLCH le plus court sur le cercle, en degrés. */
function hueGap(a: string, b: string): number {
  const d = Math.abs(parse(a).h - parse(b).h);
  return Math.min(d, 360 - d);
}

describe("lecture OKLCH", () => {
  it("le blanc et le noir donnent 21:1, l'hexadécimal et l'OKLCH s'accordent", () => {
    expect(ratio("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 1);
    expect(ratio("#ffffff", "#000000")).toBeCloseTo(21, 1);
    // Valeur notée en commentaire dans style.css : oklch(0.17 0.008 70) = #120f0c.
    expect(lum("oklch(0.17 0.008 70)")).toBeCloseTo(lum("#120f0c"), 3);
  });
});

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
  const surfaces = ["--background", "--surface", "--surface-2"];

  it(`${label} : couleurs en OKLCH (blanc pur admis en hexadécimal)`, () => {
    for (const [k, v] of Object.entries(raw)) {
      if (k === "--scrim") expect(v, k).toMatch(/^oklch\(0 0 0 \/ [\d.]+\)$/);
      else if (/^(oklch|#)/.test(v))
        expect(v === "#ffffff" || v.startsWith("oklch("), k).toBe(true);
    }
  });
  it(`${label} : texte et texte atténué ≥ 7:1 sur fond, surface et surface pressée`, () => {
    for (const fg of ["--foreground", "--muted-foreground"])
      for (const bg of surfaces)
        expect(ratio(t[fg]!, t[bg]!), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(7);
  });
  it(`${label} : fond de page plus sombre que le fond, distinct`, () => {
    expect(parse(t["--page"]!).l).toBeLessThan(parse(t["--background"]!).l);
  });
  it(`${label} : texte sur accent ≥ 7:1`, () => {
    expect(ratio(t["--accent-foreground"]!, t["--accent"]!)).toBeGreaterThanOrEqual(7);
  });
  it(`${label} : bouton plein, texte ≥ 7:1 et fond ≥ 3:1 sur les surfaces`, () => {
    expect(ratio(t["--primary-foreground"]!, t["--primary"]!)).toBeGreaterThanOrEqual(7);
    for (const bg of surfaces)
      expect(ratio(t["--primary"]!, t[bg]!), `sur ${bg}`).toBeGreaterThanOrEqual(3);
  });
  it(`${label} : erreur ≥ 4,5:1 sur fond et surfaces`, () => {
    for (const bg of surfaces)
      expect(ratio(t["--destructive"]!, t[bg]!), `sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it(`${label} : statuts (erreur, avertissement, réussite, information) ≥ 4,5:1 sur fond et surfaces`, () => {
    for (const k of ["error", "warning", "success", "info"])
      for (const bg of surfaces)
        expect(ratio(t[`--status-${k}`]!, t[bg]!), `${k} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it(`${label} : statut ≥ 4,5:1 sur son fond pastel (12 %)`, () => {
    for (const k of ["error", "warning", "success", "info"])
      for (const bg of surfaces)
        expect(
          tintRatio(t[`--status-${k}`]!, t[bg]!, 0.12),
          `${k} sur son pastel, ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);
  });
  it(`${label} : page Plan, mots et chiffres ≥ 4,5:1 sur une bande et sur une case en hausse`, () => {
    for (const k of ["force", "souffle", "souplesse"]) {
      const sorte = t[`--sorte-${k}`]!;
      expect(ratio(sorte, t["--background"]!), k).toBeGreaterThanOrEqual(4.5);
      const band = mix(sorte, t["--surface"]!, 0.16);
      for (const [name, bg] of [
        ["bande", band],
        ["hausse", mix(sorte, band, 0.26)],
      ] as const) {
        // Sur une bande, mots et chiffres sont à l'encre ; la couleur de sorte n'écrit que sur le fond.
        expect(ratio(t["--foreground"]!, bg), `${k}, ${name}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(ratio(sorte, t["--surface"]!), `${k} sur surface`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it(`${label} : puce ≥ 3:1 partout où elle se pose`, () => {
    for (const bg of surfaces)
      expect(ratio(t["--dot"]!, t[bg]!), `puce sur ${bg}`).toBeGreaterThanOrEqual(3);
    expect(ratio(t["--select-dot"]!, t["--select"]!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t["--plate-dot"]!, t["--plate"]!)).toBeGreaterThanOrEqual(3);
  });
  it(`${label} : articulations (--joint) ≥ 4,5:1 et teinte distincte de l'accent des muscles`, () => {
    for (const bg of surfaces)
      expect(ratio(t["--joint"]!, t[bg]!), `joint sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(hueGap(t["--joint"]!, t["--accent"]!)).toBeGreaterThanOrEqual(60);
  });
  it(`${label} : les quatre statuts diffèrent entre eux et de l'accent (teinte ≥ 20°)`, () => {
    const keys = ["--status-error", "--status-warning", "--status-success", "--status-info"];
    for (const [i, a] of keys.entries())
      for (const b of [...keys.slice(i + 1), "--accent"])
        expect(hueGap(t[a]!, t[b]!), `${a} / ${b}`).toBeGreaterThanOrEqual(20);
  });
  it(`${label} : lecteur, texte ≥ 12:1 et atténué ≥ 7:1 sur les fonds d'état`, () => {
    for (const s of ["--state-work", "--state-prep"]) {
      expect(ratio(t["--foreground"]!, t[s]!), `foreground sur ${s}`).toBeGreaterThanOrEqual(12);
      expect(ratio(t["--muted-foreground"]!, t[s]!), `muted sur ${s}`).toBeGreaterThanOrEqual(7);
    }
  });
  it(`${label} : contours de contrôle ≥ 3:1 (contour fort, bouton plein, anneaux)`, () => {
    for (const bg of surfaces) {
      expect(
        ratio(t["--border-strong"]!, t[bg]!),
        `border-strong sur ${bg}`,
      ).toBeGreaterThanOrEqual(3);
      expect(ratio(t["--accent"]!, t[bg]!), `accent sur ${bg}`).toBeGreaterThanOrEqual(3);
    }
    for (const bg of ["--background", "--state-prep"]) {
      expect(ratio(t["--timer-ring"]!, t[bg]!), `timer-ring sur ${bg}`).toBeGreaterThanOrEqual(3);
      expect(ratio(t["--ring"]!, t[bg]!), `ring sur ${bg}`).toBeGreaterThanOrEqual(3);
    }
    expect(t["--timer-ring-track"]).toBeTruthy();
  });
  it(`${label} : panneau du lecteur, texte ≥ 7:1, atténué ≥ 4,5:1, barre et rond ≥ 3:1`, () => {
    expect(ratio(t["--player-panel-foreground"]!, t["--player-panel"]!)).toBeGreaterThanOrEqual(7);
    expect(
      ratio(t["--player-panel-muted-foreground"]!, t["--player-panel"]!),
    ).toBeGreaterThanOrEqual(4.5);
  });
  it(`${label} : repos citron, encre ≥ 7:1 ; citron ≥ 4,5:1 sur le panneau`, () => {
    expect(ratio(t["--plate-foreground"]!, t["--state-rest"]!)).toBeGreaterThanOrEqual(7);
    expect(ratio(t["--state-rest"]!, t["--player-panel"]!)).toBeGreaterThanOrEqual(4.5);
  });
  it(`${label} : sélection de liste ≥ 4,5:1`, () => {
    expect(ratio(t["--select-foreground"]!, t["--select"]!)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t["--select"]!, t["--surface"]!)).toBeGreaterThanOrEqual(3);
  });
  it(`${label} : « fait » par inversion, le marqueur plein vaut le texte`, () => {
    expect(ratio(t["--foreground"]!, t["--background"]!)).toBeGreaterThanOrEqual(15);
  });
  it(`${label} : caution ≥ 4,5:1 en texte, ≥ 3:1 au lecteur, distincte de l'accent`, () => {
    for (const bg of ["--background", "--surface"])
      expect(ratio(t["--state-caution"]!, t[bg]!), `sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    for (const s of ["--state-work", "--state-prep"])
      expect(ratio(t["--state-caution"]!, t[s]!), `sur ${s}`).toBeGreaterThanOrEqual(3);
    // Écart de teinte OKLCH >= 25° : deux teintes voisines se confondent pour un oeil fatigué.
    expect(hueGap(t["--state-caution"]!, t["--accent"]!)).toBeGreaterThanOrEqual(25);
  });
});

describe("plaque papier (couvertures)", () => {
  const t = resolve("dark");
  it("la plaque ne change pas avec le mode", () => {
    const light = resolve("light");
    for (const k of Object.keys(t).filter((k) => k.startsWith("--plate")))
      expect(light[k], k).toBe(t[k]);
  });
  it("encre et encre atténuée ≥ 7:1 sur la plaque, encre ≥ 7:1 sur son fond pressé", () => {
    for (const fg of ["--plate-foreground", "--plate-muted-foreground"])
      expect(ratio(t[fg]!, t["--plate"]!), `${fg} sur la plaque`).toBeGreaterThanOrEqual(7);
    expect(ratio(t["--plate-foreground"]!, t["--plate-raised"]!)).toBeGreaterThanOrEqual(7);
  });
  it("encre ≥ 7:1 sur la plaque éteinte (prévue, pas faite)", () => {
    expect(ratio(t["--plate-foreground"]!, t["--plate-dim"]!)).toBeGreaterThanOrEqual(7);
  });
  it("carte du jour pas faite : encre ≥ 4,5:1 sur le papier à 60 %, dans les deux modes", () => {
    for (const m of [t, resolve("light")])
      expect(ratio(m["--plate-foreground"]!, m["--card-off"]!)).toBeGreaterThanOrEqual(4.5);
  });
  it("pastille de statut sur la plaque ≥ 4,5:1", () => {
    for (const k of ["--plate-status-success", "--plate-status-warning", "--plate-status-info"])
      expect(ratio(t[k]!, t["--plate"]!), k).toBeGreaterThanOrEqual(4.5);
  });
  it("bouton « Fait » : encre ≥ 7:1 sur le vert tendre, contour ≥ 3:1 sur la plaque", () => {
    expect(ratio(t["--plate-foreground"]!, t["--plate-done"]!)).toBeGreaterThanOrEqual(7);
    expect(ratio(t["--plate-done-border"]!, t["--plate"]!)).toBeGreaterThanOrEqual(3);
  });
  it("contour fort et anneau ≥ 3:1 sur la plaque", () => {
    expect(ratio(t["--plate-border-strong"]!, t["--plate"]!)).toBeGreaterThanOrEqual(3);
    expect(ratio(t["--plate-ring"]!, t["--plate"]!)).toBeGreaterThanOrEqual(3);
  });
  it("bouton plein sur la plaque : encre à texte clair, ≥ 7:1 sur les deux", () => {
    expect(ratio(t["--plate-action-foreground"]!, t["--plate-action"]!)).toBeGreaterThanOrEqual(7);
    expect(ratio(t["--plate-action"]!, t["--plate"]!)).toBeGreaterThanOrEqual(7);
  });
  it(".plate remet l'accent à sa paire de plaque", () => {
    const rule = /\.plate\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("--accent: var(--plate-action)");
    expect(rule).toContain("--accent-foreground: var(--plate-action-foreground)");
  });
});

describe("cascade", () => {
  it("chaque paire fond / texte a sa classe de texte (sinon elle ne peint rien)", () => {
    for (const name of ["primary", "accent", "select"])
      expect(css).toContain(`--color-${name}-foreground: var(--${name}-foreground);`);
  });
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
  it("jetons de rôle et de mouvement présents", () => {
    const dark = resolve("dark");
    for (const k of [
      "--background",
      "--surface",
      "--surface-2",
      "--page",
      "--border",
      "--border-strong",
      "--foreground",
      "--muted-foreground",
      "--accent",
      "--accent-foreground",
      "--ring",
      "--destructive",
      "--state-caution",
      "--timer-ring",
      "--timer-ring-track",
      "--radius",
      "--ease-state",
    ])
      expect(dark[k], k).toBeTruthy();
    expect(dark["--duration-state"]).toBe("200ms");
  });
  it("« fait » par inversion : plus de --state-done", () => {
    expect(source).not.toMatch(/--(color-)?state-done/);
  });
  it("cases à cocher natives à l'encre, jamais le bleu du navigateur", () => {
    expect(css).toMatch(/input\[type="checkbox"\]\s*\{[^}]*accent-color:\s*var\(--foreground\);/);
  });
  it("palette Tailwind par défaut retirée", () => {
    expect(css).toMatch(/@theme\s*\{[^}]*--color-\*:\s*initial;/);
  });
});
