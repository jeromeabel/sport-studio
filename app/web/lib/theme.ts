export type ThemeMode = "system" | "dark" | "light";
/** Un seul thème (« Studio calme ») ; seul le mode d'affichage se règle. */
export type ThemePrefs = { mode: ThemeMode };

export const THEME_MODES: readonly ThemeMode[] = ["system", "dark", "light"];
export const THEME_DEFAULTS: ThemePrefs = { mode: "system" };

/** Lecture tolérante : JSON invalide ou valeur inconnue → défaut ; l'ancien champ `name` est ignoré. */
export function readThemePrefs(raw: string | null): ThemePrefs {
  let v: unknown;
  try {
    v = raw === null ? null : JSON.parse(raw);
  } catch {
    v = null;
  }
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const mode = THEME_MODES.find((m) => m === o.mode) ?? THEME_DEFAULTS.mode;
  return { mode };
}

/** Pose le mode d'affichage, puis aligne `theme-color` sur le fond calculé. */
export function applyTheme(root: HTMLElement, prefs: ThemePrefs): void {
  delete root.dataset.theme; // reste d'un ancien réglage à deux thèmes
  root.dataset.mode = prefs.mode;
  const bg = getComputedStyle(root).getPropertyValue("--background").trim();
  if (!bg) return;
  for (const meta of root.ownerDocument.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", bg);
    meta.removeAttribute("media");
  }
}
