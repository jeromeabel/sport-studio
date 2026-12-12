import type { SeanceType } from "../../domain/schema";

/**
 * Couvertures de séance : un lavis par famille (type de séance), jamais une image d'exercice.
 * Toujours de l'encre sur une plaque papier (`.plate`), en sombre comme en clair.
 */
export type CoverFamily =
  "renfo" | "mobilite" | "souplesse" | "cardio" | "equilibre" | "pause" | "mobilite-quotidienne";

/** Ce que la couverture lit d'une séance. */
export type CoverSubject = { type?: SeanceType | undefined; daily?: boolean | undefined };

// URL statiques : Vite les suit une à une au build (pas de chemin calculé).
const COVER_URL: Record<CoverFamily, string> = {
  renfo: new URL("../assets/covers/renfo.webp", import.meta.url).href,
  mobilite: new URL("../assets/covers/mobilite.webp", import.meta.url).href,
  souplesse: new URL("../assets/covers/souplesse.webp", import.meta.url).href,
  cardio: new URL("../assets/covers/cardio.webp", import.meta.url).href,
  equilibre: new URL("../assets/covers/equilibre.webp", import.meta.url).href,
  pause: new URL("../assets/covers/pause.webp", import.meta.url).href,
  "mobilite-quotidienne": new URL("../assets/covers/mobilite-quotidienne.webp", import.meta.url)
    .href,
};

const TYPE_FAMILY: Record<SeanceType, CoverFamily> = {
  renfo: "renfo",
  mobilite: "mobilite",
  souplesse: "souplesse",
  cardio: "cardio",
  equilibre: "equilibre",
  bureau: "pause",
};

/** Famille de couverture : le type ; mobilité « chaque jour » → sa couverture ; sans type → rien. */
export function coverFamily(s: CoverSubject): CoverFamily | null {
  if (!s.type) return null;
  if (s.type === "mobilite" && s.daily) return "mobilite-quotidienne";
  return TYPE_FAMILY[s.type];
}

/**
 * Cadrage de la couverture dans la carte du jour, repris de la maquette (carte de 328 × 184 px) :
 * figure agrandie, coupée exprès par le bord de la carte. Hauteur de l'image, écart au bord bas
 * (négatif = coupée) et au bord droit, en px ; ancrée en bas à droite, donc stable quand la carte
 * grandit.
 */
export type CoverFrame = { height: number; bottom: number; right: number };

const CARD_FRAME: Record<CoverFamily, CoverFrame> = {
  renfo: { height: 208, bottom: -26, right: 6 },
  mobilite: { height: 229, bottom: -49, right: 24 },
  souplesse: { height: 148, bottom: 20, right: 2 },
  cardio: { height: 274, bottom: -98, right: 5 },
  equilibre: { height: 225, bottom: -40, right: 8 },
  pause: { height: 226, bottom: -12, right: 18 },
  "mobilite-quotidienne": { height: 235, bottom: -52, right: 20 },
};

export function cardFrame(s: CoverSubject): CoverFrame | null {
  const family = coverFamily(s);
  return family ? CARD_FRAME[family] : null;
}

export function seanceCover(s: CoverSubject): string | null {
  const family = coverFamily(s);
  return family ? COVER_URL[family] : null;
}
