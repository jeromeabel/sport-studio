import type { Bundle } from "./bundle.ts";
import { EQUIPMENT, type Activity, type Equipment, type Need, type Place } from "./schema.ts";

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  elastique: "élastique",
  matelas: "matelas",
  chaise: "chaise",
  mur: "mur",
  marche: "marche d'escalier",
  "corde-a-sauter": "corde à sauter",
  chaussures: "chaussures de jogging",
};

export const NEED_LABELS: Record<Need, string> = {
  porte: "porte",
  barre: "barre de traction",
  montant: "montant ou poteau",
};

/** Libellé français d'une activité libre. */
export const ACTIVITY_LABEL: Record<Activity, string> = {
  karate: "Karaté",
  velo: "Vélo",
  marche: "Marche",
  footing: "Footing",
};

/** Titre d'un élément du jour visé par le journal : slug de séance, ou identifiant d'activité. */
export function targetTitle(bundle: Bundle | null | undefined, key: string): string {
  const seance = bundle?.seances.find((s) => s.slug === key);
  return seance?.title ?? (ACTIVITY_LABEL as Record<string, string>)[key] ?? key;
}

export const PLACE_LABELS: Record<Place, string> = {
  interieur: "en intérieur",
  exterieur: "en extérieur",
};

/** Matériel demandé par une activité de jour, sans rien saisir. */
export const ACTIVITY_EQUIPMENT: Record<Activity, Equipment[]> = {
  marche: ["chaussures"],
  footing: ["chaussures"],
  karate: [],
  velo: [],
};

/** Texte « À prévoir » (sans le préfixe) : matériel dans l'ordre de EQUIPMENT, puis le lieu. */
export function formatKit(equipment: Equipment[], place?: Place): string {
  const items = EQUIPMENT.filter((e) => equipment.includes(e))
    .map((e) => EQUIPMENT_LABELS[e])
    .join(", ");
  const where = place === undefined ? "" : PLACE_LABELS[place];
  return [items, where].filter((part) => part !== "").join(" · ");
}
