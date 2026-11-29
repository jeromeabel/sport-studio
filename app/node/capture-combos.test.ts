import { describe, expect, it } from "vitest";
import { captureCombos } from "./capture-combos.ts";

describe("captureCombos", () => {
  it("sans thème : les deux thèmes, calme sombre 360×640 d'abord", () => {
    const c = captureCombos(undefined);
    expect(c).toHaveLength(8);
    expect(c[0]).toEqual({
      theme: "calme",
      scheme: "dark",
      width: 360,
      height: 640,
      dir: "calme-dark-360x640",
    });
    expect(c.map((x) => x.dir)).toContain("calme-jour-light-412x915");
  });

  it("un thème : quatre combinaisons", () => {
    const c = captureCombos("calme-jour");
    expect(c).toHaveLength(4);
    expect(c.every((x) => x.theme === "calme-jour")).toBe(true);
  });

  it("thème inconnu : erreur", () => {
    expect(() => captureCombos("x")).toThrow("thème inconnu : x (calme, calme-jour)");
  });
});
