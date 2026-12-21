import type { Component } from "vue";
import { ACTIVITY_LABEL } from "../../domain/kit";
import {
  Activity as ActivityIcon,
  Bike,
  Coffee,
  Dumbbell,
  Footprints,
  HandFist,
  HeartPulse,
  MoveHorizontal,
  PersonStanding,
  Rotate3d,
  Ruler,
  SportShoe,
  Sunrise,
} from "@lucide/vue";
import type { Activity, SeanceType } from "../../domain/schema";
import type { ReperePart } from "../../domain/reperes";

/**
 * Icônes de type (DESIGN.md, § Icônes ; table 9.3 des références). Lot 14a : les deux séances
 * du quotidien ont des icônes de la même famille, les moments de la journée : `coffee` pour la
 * pause, `sunrise` pour la mobilité de chaque jour.
 * Une icône n'est qu'un repère : elle va toujours avec son libellé, jamais seule.
 */
export const NEUTRAL_ICON: Component = ActivityIcon;

/** Groupe de la bibliothèque pour une séance sans type. */
export const OTHER_GROUP_LABEL = "Autres";

export const SEANCE_TYPE_LABEL: Record<SeanceType, string> = {
  renfo: "Renfo",
  mobilite: "Mobilité",
  souplesse: "Souplesse",
  bureau: "Pause",
  cardio: "Cardio",
  equilibre: "Équilibre",
};

const SEANCE_TYPE_ICON: Record<SeanceType, Component> = {
  renfo: Dumbbell,
  mobilite: Rotate3d,
  souplesse: MoveHorizontal,
  bureau: Coffee,
  cardio: HeartPulse,
  equilibre: PersonStanding,
};

export { ACTIVITY_LABEL };

const ACTIVITY_ICON: Record<Activity, Component> = {
  karate: HandFist,
  velo: Bike,
  marche: Footprints,
  footing: SportShoe,
};

export const seanceIcon = (type: SeanceType | undefined): Component =>
  type ? SEANCE_TYPE_ICON[type] : NEUTRAL_ICON;

/** Séance « chaque jour » : la mobilité quotidienne a son icône, les autres gardent celle du type. */
export const dailyIcon = (type: SeanceType | undefined): Component =>
  type === "mobilite" ? Sunrise : seanceIcon(type);

/** Icône d'une séance, selon son type et son rythme (`daily`). */
export const iconOfSeance = (s: {
  type?: SeanceType | undefined;
  daily?: boolean | undefined;
}): Component => (s.daily ? dailyIcon(s.type) : seanceIcon(s.type));

/** Rond de jour (bande, calendrier) : sans type, rond vide plutôt qu'une icône neutre. */
export const seanceDotIcon = (type: SeanceType | undefined): Component | null =>
  type ? SEANCE_TYPE_ICON[type] : null;

export const activityIcon = (activity: Activity | undefined): Component =>
  activity ? ACTIVITY_ICON[activity] : NEUTRAL_ICON;

/**
 * Icône d'une activité d'après son libellé seul : « Marche 30 min » garde les empreintes de
 * « Marche » (le libellé commence par celui d'une activité connue).
 */
export const activityIconOfLabel = (label: string): Component => {
  const l = label.toLowerCase();
  const known = (Object.keys(ACTIVITY_ICON) as Activity[]).find((a) => {
    const name = ACTIVITY_LABEL[a].toLowerCase();
    return l === name || l.startsWith(`${name} `);
  });
  return activityIcon(known);
};

/** Icône de la partie d'un test (tuiles des tests clés) : celle du type le plus proche. */
const PART_ICON: Record<ReperePart, Component> = {
  force: Dumbbell,
  geste: Rotate3d,
  souplesse: MoveHorizontal,
  mesure: Ruler,
};
export const partIcon = (part: ReperePart): Component => PART_ICON[part];
