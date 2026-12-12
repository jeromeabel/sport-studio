import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cssColorToHex, cssLengthToPx, extractCodeTokens, oklchToHex } from "./figma-tokens.ts";

describe("couleurs", () => {
  it("convertit OKLCH en hexadécimal sRGB", () => {
    expect(oklchToHex(0, 0, 0)).toBe("#000000");
    expect(oklchToHex(1, 0, 0)).toBe("#ffffff");
    expect(cssColorToHex("oklch(0.78 0.13 60)")).toBe("#f4a25c");
    expect(cssColorToHex("oklch(0.45 0.115 45)")).toBe("#873c14");
  });

  it("garde la transparence en `#rrggbbaa`", () => {
    expect(cssColorToHex("oklch(0 0 0 / 0.6)")).toBe("#00000099");
    expect(cssColorToHex("oklch(0 0 0 / 50%)")).toBe("#00000080");
  });

  it("lit l'hexadécimal court ou long, refuse le reste", () => {
    expect(cssColorToHex("#FFF")).toBe("#ffffff");
    expect(cssColorToHex("#ffffff")).toBe("#ffffff");
    expect(cssColorToHex("1rem")).toBeNull();
    expect(cssColorToHex("cubic-bezier(0.16, 1, 0.3, 1)")).toBeNull();
  });
});

it("convertit rem et px en px", () => {
  expect(cssLengthToPx("1rem")).toBe(16);
  expect(cssLengthToPx("0.875rem")).toBe(14);
  expect(cssLengthToPx("3px")).toBe(3);
  expect(cssLengthToPx("100ms")).toBeNull();
});

const css = `
/* commentaire : --faux: #000; */
:root {
  --background: oklch(0 0 0); /* #000 */
  --surface: #111111;
  --scrim: oklch(0 0 0 / 0.6);
  --radius: 1rem;
  --duration-fast: 100ms;
}
@media (prefers-color-scheme: light) {
  :root:not([data-mode="dark"]) {
    --background: #abcdef;
  }
}
:root[data-mode="light"] {
  --background: oklch(1 0 0);
  --surface: #ffffff;
  --scrim: oklch(0 0 0 / 0.5);
}
@theme {
  --color-*: initial;
  --text-sm: 0.875rem;
  --text-sm--line-height: 1.375;
  --text-timer: 6rem;
  --text-timer--line-height: 1;
}
@theme inline {
  --color-background: var(--background);
  --font-sans: "Ma Police Variable", system-ui, sans-serif;
}
`;

describe("extractCodeTokens", () => {
  const t = extractCodeTokens(css);

  it("résout les couleurs dans les deux modes, sans le bloc @media", () => {
    expect(t.colors).toEqual({
      "--background": { dark: "#000000", light: "#ffffff" },
      "--surface": { dark: "#111111", light: "#ffffff" },
      "--scrim": { dark: "#00000099", light: "#00000080" },
    });
  });

  it("sépare longueurs, texte, police et reste", () => {
    expect(t.dimensions).toEqual({ "--radius": 16 });
    expect(t.text).toEqual({
      sm: { fontSize: 14, lineHeight: 19.25 },
      timer: { fontSize: 96, lineHeight: 96 },
    });
    expect(t.fontFamily).toBe("Ma Police Variable");
    expect(t.other).toEqual({ "--duration-fast": "100ms" });
  });

  it("refuse une feuille sans bloc clair", () => {
    expect(() => extractCodeTokens(":root { --a: #000; }")).toThrow(/data-mode="light"/);
  });
});

describe("style.css réel", () => {
  const real = extractCodeTokens(
    readFileSync(new URL("../web/style.css", import.meta.url), "utf8"),
  );

  it("porte les rôles de base et l'échelle de texte", () => {
    expect(real.colors["--accent"]).toEqual({ dark: "#f4a25c", light: "#873c14" });
    expect(real.colors["--surface"]?.light).toBe("#ffffff");
    expect(real.dimensions["--radius"]).toBe(16);
    expect(Object.keys(real.text).sort()).toEqual(["base", "lg", "sm", "timer", "xl"]);
    expect(real.fontFamily).toBe("Atkinson Hyperlegible Next Variable");
  });
});
