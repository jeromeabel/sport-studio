import { describe, expect, test } from "vitest";
import { frenchSpacing } from "./french-spacing";

describe("frenchSpacing", () => {
  test("espace insécable avant : ; ! ?", () => {
    expect(frenchSpacing("Jambes : 48 h ; repos ! ok ?")).toBe("Jambes : 48 h ; repos ! ok ?");
  });
  test("laisse le reste intact", () => {
    expect(frenchSpacing("Sans ponctuation")).toBe("Sans ponctuation");
    expect(frenchSpacing("12:30 et a:b")).toBe("12:30 et a:b");
  });
});
