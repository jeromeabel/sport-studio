import { describe, expect, it } from "vitest";
import { checkStudio } from "../domain/studio.ts";
import { loadStudioFiles } from "./load.ts";

const ROOT = "app/test/fixtures/studio";

describe("loadStudioFiles", () => {
  it("lit les notes et images des quatre dossiers, triées, sans data/profil", async () => {
    const files = await loadStudioFiles(ROOT);
    expect(files.notes.map((n) => n.path)).toEqual([
      "catalogue/planche.md",
      "catalogue/pont-fessier.md",
      "data/catalogue/gainage-lateral.md",
      "data/seances/renfo-base.md",
      "data/programmes/automne.md",
      "data/conseils/coudes.md",
    ]);
    expect([...files.images].sort()).toEqual([
      "catalogue/planche.png",
      "catalogue/pont-fessier.png",
      "data/catalogue/gainage-lateral.png",
    ]);
    expect(files.notes.some((n) => n.path.includes("profil"))).toBe(false);
    expect(checkStudio(files).errors).toEqual([]);
  });

  it("dossiers absents = vides", async () => {
    const files = await loadStudioFiles("app/test/fixtures/inexistant");
    expect(files.notes).toEqual([]);
    expect(files.images.size).toBe(0);
  });
});
