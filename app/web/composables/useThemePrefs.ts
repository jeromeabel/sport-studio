import { useStorage } from "@vueuse/core";
import { readThemePrefs, THEME_DEFAULTS, type ThemePrefs } from "../lib/theme";

/** Thème et mode d'affichage ; une valeur stockée corrompue retombe sur les défauts. */
export function useThemePrefs() {
  return useStorage<ThemePrefs>("theme", THEME_DEFAULTS, undefined, {
    serializer: { read: readThemePrefs, write: JSON.stringify },
  });
}
