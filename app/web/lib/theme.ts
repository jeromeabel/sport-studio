export type ThemeName = "calme" | "calme-jour";
export type ThemeMode = "system" | "dark" | "light";
export type ThemePrefs = { name: ThemeName; mode: ThemeMode };

export const THEME_NAMES: readonly ThemeName[] = ["calme", "calme-jour"];
export const THEME_MODES: readonly ThemeMode[] = ["system", "dark", "light"];
export const THEME_DEFAULTS: ThemePrefs = { name: "calme", mode: "system" };

/** Lecture tolérante : JSON invalide ou valeur inconnue → défaut, champ par champ. */
export function readThemePrefs(raw: string | null): ThemePrefs {
  let v: unknown;
  try {
    v = raw === null ? null : JSON.parse(raw);
  } catch {
    v = null;
  }
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const name = THEME_NAMES.find((n) => n === o.name) ?? THEME_DEFAULTS.name;
  const mode = THEME_MODES.find((m) => m === o.mode) ?? THEME_DEFAULTS.mode;
  return { name, mode };
}

/** Pose les attributs de thème, puis aligne `theme-color` sur le fond calculé. */
export function applyTheme(root: HTMLElement, prefs: ThemePrefs): void {
  root.dataset.theme = prefs.name;
  root.dataset.mode = prefs.mode;
  const bg = getComputedStyle(root).getPropertyValue("--background").trim();
  if (!bg) return;
  for (const meta of root.ownerDocument.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", bg);
    meta.removeAttribute("media");
  }
}
