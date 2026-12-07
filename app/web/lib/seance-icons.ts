import type { Component } from "vue";
import { ACTIVITY_LABEL } from "../../domain/kit";
import {
  Activity as ActivityIcon,
  Armchair,
  Bike,
  Dumbbell,
  Footprints,
  HandFist,
  HandHeart,
  HeartPulse,
  MoveHorizontal,
  PersonStanding,
  Rotate3d,
  SportShoe,
} from "@lucide/vue";
import type { Activity, SeanceType } from "../../domain/schema";

/**
 * Icônes de type (DESIGN.md, § Icônes ; table 9.3 des références, `armchair` pour la pause bureau).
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
  kine: "Kiné",
  cardio: "Cardio",
  equilibre: "Équilibre",
};

const SEANCE_TYPE_ICON: Record<SeanceType, Component> = {
  renfo: Dumbbell,
  mobilite: Rotate3d,
  souplesse: MoveHorizontal,
  bureau: Armchair,
  kine: HandHeart,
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

/** Rond de jour (bande, calendrier) : sans type, rond vide plutôt qu'une icône neutre. */
export const seanceDotIcon = (type: SeanceType | undefined): Component | null =>
  type ? SEANCE_TYPE_ICON[type] : null;

export const activityIcon = (activity: Activity | undefined): Component =>
  activity ? ACTIVITY_ICON[activity] : NEUTRAL_ICON;
