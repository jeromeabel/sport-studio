import { expect, test } from "vitest";
import { checkStudio } from "../../domain/studio";
import { loadStudioFiles } from "../../node/load";
import { phoneRoute } from "./phone";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));

test("phoneRoute", () => {
  expect(phoneRoute(studio, { kind: "seance", slug: "renfo-demo" })).toBe("/seance/renfo-demo");
  expect(phoneRoute(studio, { kind: "jour", date: "2026-12-01" })).toBe("/jour/2026-12-01");
  // planche : Circuit démo long < Renfo démo (par titre)
  expect(phoneRoute(studio, { kind: "exercice", slug: "planche" })).toBe(
    "/seance/circuit-demo-long",
  );
  expect(phoneRoute({ ...studio, seances: [] }, { kind: "exercice", slug: "planche" })).toBe("/");
  expect(phoneRoute(studio, { kind: "accueil" })).toBe("/");
});
