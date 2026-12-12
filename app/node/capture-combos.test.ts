import { describe, expect, it } from "vitest";
import { captureCombos } from "./capture-combos.ts";

describe("captureCombos", () => {
  it("par défaut : sombre seul, trois formats", () => {
    const c = captureCombos();
    expect(c.map((x) => x.dir)).toEqual(["dark-360x640", "dark-412x915", "dark-1440x900"]);
  });
  it("clair en option : sombre et clair × trois formats, sombre 360×640 d'abord", () => {
    const c = captureCombos({ light: true });
    expect(c).toHaveLength(6);
    expect(c[0]).toEqual({
      scheme: "dark",
      width: 360,
      height: 640,
      dir: "dark-360x640",
      mobile: true,
    });
    expect(c.map((x) => x.dir)).toContain("light-412x915");
  });
  it("le grand écran n'est pas un téléphone", () => {
    const c = captureCombos({ light: true });
    expect(c).toContainEqual({
      scheme: "dark",
      width: 1440,
      height: 900,
      dir: "dark-1440x900",
      mobile: false,
    });
    expect(c).toContainEqual({
      scheme: "light",
      width: 1440,
      height: 900,
      dir: "light-1440x900",
      mobile: false,
    });
  });
});
