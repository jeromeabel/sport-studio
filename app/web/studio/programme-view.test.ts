import { expect, test } from "vitest";
import { noteBeside } from "./programme-view";

test("noteBeside : ni Markdown, ni titre redit", () => {
  expect(noteBeside("**Renfo du haut** : 25 min", "Renfo du haut · Pause en plus")).toBe("25 min");
  expect(noteBeside("Journée *calme*", "Renfo du haut")).toBe("Journée calme");
  expect(noteBeside(undefined, "")).toBe("");
});
