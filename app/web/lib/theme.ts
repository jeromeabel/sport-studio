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

/**
 * `theme-color` en hexadécimal sRGB (l'OKLCH n'y est pas sûr partout) : `--background` de
 * style.css, sombre et clair (vérifié par theme.test.ts).
 */
export const THEME_COLOR = { dark: "#120f0c", light: "#f9f6f2" } as const;

/** Schéma visé par une meta d'après son `media` ; sans `media`, aucun. */
function metaScheme(meta: Element): "dark" | "light" | undefined {
  const media = meta.getAttribute("media") ?? "";
  if (media.includes("dark")) return "dark";
  if (media.includes("light")) return "light";
  return undefined;
}

/**
 * Pose le mode d'affichage, puis aligne `theme-color`. Les `media` d'index.html restent :
 * en mode système chaque meta garde la couleur de son schéma (une meta sans `media` prend celle
 * du schéma réel, `systemDark`) ; en mode forcé toutes prennent la couleur du mode, quel que
 * soit le schéma du système.
 */
export function applyTheme(root: HTMLElement, prefs: ThemePrefs, systemDark: boolean): void {
  delete root.dataset.theme; // reste d'un ancien réglage à deux thèmes
  root.dataset.mode = prefs.mode;
  const system = systemDark ? "dark" : "light";
  for (const meta of root.ownerDocument.querySelectorAll('meta[name="theme-color"]')) {
    const scheme = prefs.mode === "system" ? (metaScheme(meta) ?? system) : prefs.mode;
    meta.setAttribute("content", THEME_COLOR[scheme]);
  }
}
