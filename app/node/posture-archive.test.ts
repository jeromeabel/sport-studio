import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { archiveReplaced } from "./posture-archive.ts";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "archive-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("copie l'image et son original, sans écraser la première copie du jour", () => {
  put("data/catalogue/squat-2.png", "ancienne");
  put("data/archives/postures-couleur/squat-2.png", "couleur");
  expect(archiveReplaced(root, "squat-2.png", "20270101")).toEqual([
    "data/archives/postures-remplacees/squat-2-20270101.png",
    "data/archives/postures-remplacees/squat-2-20270101-couleur.png",
  ]);
  put("data/catalogue/squat-2.png", "essai");
  expect(archiveReplaced(root, "squat-2.png", "20270101")).toEqual([]);
  expect(read("data/archives/postures-remplacees/squat-2-20270101.png")).toBe("ancienne");
  expect(read("data/archives/postures-remplacees/squat-2-20270101-couleur.png")).toBe("couleur");
});

test("nouvelle image : rien à copier", () => {
  expect(archiveReplaced(root, "squat.png", "20270101")).toEqual([]);
});
