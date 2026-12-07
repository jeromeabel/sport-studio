import { describe, expect, it } from "vitest";
import { Activity as ActivityIcon, Armchair, Dumbbell, SportShoe } from "@lucide/vue";
import { ACTIVITIES, SEANCE_TYPES } from "../../domain/schema";
import {
  ACTIVITY_LABEL,
  NEUTRAL_ICON,
  OTHER_GROUP_LABEL,
  SEANCE_TYPE_LABEL,
  activityIcon,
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
  it("table retenue : renfo = haltère, pause bureau = fauteuil, footing = chaussure", () => {
    expect(seanceIcon("renfo")).toBe(Dumbbell);
    expect(seanceIcon("bureau")).toBe(Armchair);
    expect(activityIcon("footing")).toBe(SportShoe);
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
    expect(seanceDotIcon("bureau")).toBe(Armchair);
  });
  it("seanceIcon garde l'icône neutre sans type (cartes et listes)", () => {
    expect(seanceIcon(undefined)).toBe(NEUTRAL_ICON);
  });
});
