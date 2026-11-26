import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { findLeaks } from "./domain/leaks";

test("aucun fichier suivi par git ne fuit", () => {
  const paths = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  const files = paths.map((path) => ({
    path,
    content:
      path.startsWith("catalogue/") && path.endsWith(".md") ? readFileSync(path, "utf8") : "",
  }));
  expect(findLeaks(files)).toEqual([]);
});
