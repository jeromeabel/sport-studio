import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { findLeaks, findOrphanImages, isCatalogueNote } from "../domain/leaks.ts";
import { serializeNote } from "../domain/note.ts";
import { orphanImagesInRepo, stagedFiles, trackedFiles } from "./staged.ts";

const note = (isPrivate: boolean) =>
  serializeNote(
    {
      name: "Planche",
      type: "renfo",
      zones: [],
      private: isPrivate,
      postures: [{ image: "planche.png", label: "Tenue" }],
    },
    "- Coudes\n",
  );

let dir: string;
const git = (...args: string[]) =>
  execFileSync("git", args, {
    cwd: dir,
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
  });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "leaks-"));
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  mkdirSync(join(dir, "catalogue"));
  writeFileSync(join(dir, "catalogue/x.md"), note(false));
  git("add", ".");
  git("commit", "-q", "-m", "init");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("stagedFiles + findLeaks", () => {
  test("fichier remplacé par un lien symbolique (statut T) → listé", () => {
    rmSync(join(dir, "catalogue/x.md"));
    symlinkSync("elsewhere.md", join(dir, "catalogue/x.md"));
    git("add", "catalogue/x.md");
    expect(stagedFiles(dir).map((f) => f.path)).toEqual(["catalogue/x.md"]);
  });

  test("rien d'indexé → rien", () => {
    expect(findLeaks(stagedFiles(dir))).toEqual([]);
  });

  test("renommage catalogue/ → data/ → refus", () => {
    mkdirSync(join(dir, "data"));
    git("mv", "catalogue/x.md", "data/x.md");
    const leaks = findLeaks(stagedFiles(dir));
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toMatch(/^data\/x\.md/);
  });

  test("note publique passée private: true → refus", () => {
    writeFileSync(join(dir, "catalogue/x.md"), note(true));
    git("add", "catalogue/x.md");
    const leaks = findLeaks(stagedFiles(dir));
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toMatch(/private: true/);
  });

  test("la version indexée compte, pas celle du dossier de travail", () => {
    writeFileSync(join(dir, "catalogue/x.md"), note(true));
    git("add", "catalogue/x.md");
    writeFileSync(join(dir, "catalogue/x.md"), note(false));
    expect(findLeaks(stagedFiles(dir))).toHaveLength(1);
  });

  test("PNG indexé sous catalogue/ sans posture qui le cite → refus ; cité → accepté", () => {
    const orphans = () =>
      findOrphanImages(
        stagedFiles(dir).map((f) => f.path),
        trackedFiles(dir).filter((f) => isCatalogueNote(f.path)),
      );
    writeFileSync(join(dir, "catalogue/planche.png"), "png");
    writeFileSync(join(dir, "catalogue/x-2.png"), "png");
    git("add", "catalogue");
    const r = orphans();
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/^catalogue\/x-2\.png/);
  });

  test("PNG orphelin déjà suivi, hors du commit → signalé", () => {
    writeFileSync(join(dir, "catalogue/vieux.png"), "png");
    git("add", "catalogue");
    git("commit", "-q", "-m", "png");
    expect(stagedFiles(dir)).toEqual([]);
    const r = orphanImagesInRepo(dir);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/^catalogue\/vieux\.png/);
  });

  test("PNG orphelin en .PNG déjà suivi → signalé, avec la commande git rm --cached", () => {
    writeFileSync(join(dir, "catalogue/Vieux.PNG"), "png");
    git("add", "catalogue");
    git("commit", "-q", "-m", "png");
    const r = orphanImagesInRepo(dir);
    expect(r).toHaveLength(1);
    expect(r[0]).toContain("git rm --cached catalogue/Vieux.PNG");
  });
});
