import { describe, expect, it } from "vitest";
import {
  Activity as ActivityIcon,
  Coffee,
  Dumbbell,
  Rotate3d,
  SportShoe,
  Sunrise,
} from "@lucide/vue";
import { ACTIVITIES, SEANCE_TYPES } from "../../domain/schema";
import {
  ACTIVITY_LABEL,
  NEUTRAL_ICON,
  OTHER_GROUP_LABEL,
  SEANCE_TYPE_LABEL,
  activityIcon,
  dailyIcon,
  iconOfSeance,
  seanceDotIcon,
  seanceIcon,
} from "./seance-icons";

describe("icônes de séance", () => {
  it("chaque type a une icône à lui et un libellé", () => {
    for (const t of SEANCE_TYPES) {
      expect(seanceIcon(t), t).toBeTruthy();
      expect(seanceIcon(t), t).not.toBe(NEUTRAL_ICON);
      expect(SEANCE_TYPE_LABEL[t], t).toMatch(/\S/);
    }
    expect(new Set(SEANCE_TYPES.map(seanceIcon)).size).toBe(SEANCE_TYPES.length);
  });
  it("chaque activité a une icône à elle et un libellé", () => {
    for (const a of ACTIVITIES) {
      expect(activityIcon(a), a).toBeTruthy();
      expect(activityIcon(a), a).not.toBe(NEUTRAL_ICON);
      expect(ACTIVITY_LABEL[a], a).toMatch(/\S/);
    }
    expect(new Set(ACTIVITIES.map(activityIcon)).size).toBe(ACTIVITIES.length);
  });
  // Lot 14a : la pause passe du fauteuil à la tasse (même famille que la mobilité quotidienne).
  it("table retenue : renfo = haltère, pause bureau = tasse, footing = chaussure", () => {
    expect(seanceIcon("renfo")).toBe(Dumbbell);
    expect(seanceIcon("bureau")).toBe(Coffee);
    expect(activityIcon("footing")).toBe(SportShoe);
  });
  it("quotidien : mobilité de chaque jour = lever de soleil, distincte de la pause et des types", () => {
    expect(dailyIcon("mobilite")).toBe(Sunrise);
    expect(dailyIcon("mobilite")).not.toBe(seanceIcon("bureau"));
    expect(SEANCE_TYPES.map((t) => seanceIcon(t))).not.toContain(Sunrise);
    expect(dailyIcon("souplesse")).toBe(seanceIcon("souplesse"));
    expect(dailyIcon(undefined)).toBe(NEUTRAL_ICON);
    expect(iconOfSeance({ type: "mobilite", daily: true })).toBe(Sunrise);
    expect(iconOfSeance({ type: "mobilite" })).toBe(Rotate3d);
    expect(iconOfSeance({})).toBe(NEUTRAL_ICON);
  });
  it("type absent : icône neutre, groupe « Autres »", () => {
    expect(seanceIcon(undefined)).toBe(NEUTRAL_ICON);
    expect(activityIcon(undefined)).toBe(NEUTRAL_ICON);
    expect(NEUTRAL_ICON).toBe(ActivityIcon);
    expect(OTHER_GROUP_LABEL).toBe("Autres");
  });
  it("bureau se lit Pause", () => {
    expect(SEANCE_TYPE_LABEL.bureau).toBe("Pause");
  });
  it("seanceDotIcon : null sans type, l'icône du type sinon", () => {
    expect(seanceDotIcon(undefined)).toBeNull();
    expect(seanceDotIcon("renfo")).toBe(Dumbbell);
    expect(seanceDotIcon("bureau")).toBe(Coffee);
  });
  it("seanceIcon garde l'icône neutre sans type (cartes et listes)", () => {
    expect(seanceIcon(undefined)).toBe(NEUTRAL_ICON);
  });
});

it("activityIconOfLabel : « Marche 30 min » garde l'icône de « Marche », un libellé libre reste neutre", async () => {
  const { activityIcon, activityIconOfLabel, NEUTRAL_ICON } = await import("./seance-icons");
  expect(activityIconOfLabel("Marche 30 min")).toBe(activityIcon("marche"));
  expect(activityIconOfLabel("Vélo")).toBe(activityIcon("velo"));
  expect(activityIconOfLabel("Marchepied")).toBe(NEUTRAL_ICON);
  expect(activityIconOfLabel("Yoga")).toBe(NEUTRAL_ICON);
});
