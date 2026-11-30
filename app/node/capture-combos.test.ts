import { describe, expect, it } from "vitest";
import { captureCombos } from "./capture-combos.ts";

describe("captureCombos", () => {
  it("sombre et clair × deux formats, sombre 360×640 d'abord", () => {
    const c = captureCombos();
    expect(c).toHaveLength(4);
    expect(c[0]).toEqual({ scheme: "dark", width: 360, height: 640, dir: "dark-360x640" });
    expect(c.map((x) => x.dir)).toContain("light-412x915");
  });
});
