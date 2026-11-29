import { THEME_NAMES, type ThemeName } from "../web/lib/theme.ts";

export type CaptureCombo = {
  theme: ThemeName;
  scheme: "dark" | "light";
  width: number;
  height: number;
  dir: string;
};

const SCHEMES = ["dark", "light"] as const;
const SIZES = [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
] as const;

/** Combinaisons thème × schéma × format ; `undefined` = tous les thèmes. */
export function captureCombos(theme: string | undefined): CaptureCombo[] {
  const names = theme === undefined ? THEME_NAMES : THEME_NAMES.filter((n) => n === theme);
  if (names.length === 0) throw new Error(`thème inconnu : ${theme} (${THEME_NAMES.join(", ")})`);
  return names.flatMap((t) =>
    SCHEMES.flatMap((scheme) =>
      SIZES.map(({ width, height }) => ({
        theme: t,
        scheme,
        width,
        height,
        dir: `${t}-${scheme}-${width}x${height}`,
      })),
    ),
  );
}
