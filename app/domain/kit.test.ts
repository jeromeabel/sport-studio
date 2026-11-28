import { describe, expect, it } from "vitest";
import { ACTIVITY_EQUIPMENT, EQUIPMENT_LABELS, PLACE_LABELS, formatKit } from "./kit.ts";
import { EQUIPMENT, PLACES } from "./schema.ts";

describe("kit", () => {
  it("formatKit : ordre de EQUIPMENT, lieu après « · », vide si rien", () => {
    expect(formatKit(["chaise", "elastique"], "exterieur")).toBe(
      "élastique, chaise · en extérieur",
    );
    expect(formatKit([], "interieur")).toBe("en intérieur");
    expect(formatKit([])).toBe("");
  });
  it("ACTIVITY_EQUIPMENT : marche et footing demandent les chaussures", () => {
    expect(formatKit(ACTIVITY_EQUIPMENT.footing)).toBe("chaussures de jogging");
    expect(ACTIVITY_EQUIPMENT.marche).toEqual(["chaussures"]);
    expect(ACTIVITY_EQUIPMENT.karate).toEqual([]);
    expect(ACTIVITY_EQUIPMENT.velo).toEqual([]);
  });
  it("libellés pour chaque clé", () => {
    expect(Object.keys(EQUIPMENT_LABELS)).toEqual([...EQUIPMENT]);
    expect(Object.keys(PLACE_LABELS)).toEqual([...PLACES]);
    expect(formatKit(["marche", "corde-a-sauter"])).toBe("marche d'escalier, corde à sauter");
  });
});
