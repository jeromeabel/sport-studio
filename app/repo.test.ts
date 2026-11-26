import { expect, test } from "vitest";
import { findLeaks } from "./domain/leaks";
import { trackedFiles } from "./node/staged";

test("aucun fichier suivi par git ne fuit", () => {
  expect(findLeaks(trackedFiles(process.cwd()))).toEqual([]);
});
