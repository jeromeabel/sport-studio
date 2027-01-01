import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { loadRefTargets } from "./refs.ts";

let root: string;
beforeEach(async () => (root = await mkdtemp(join(tmpdir(), "refs-"))));
afterEach(() => rm(root, { recursive: true, force: true }));

const put = async (path: string, text: string) => {
  await mkdir(join(root, path, ".."), { recursive: true });
  await writeFile(join(root, path), text);
};
const source = (id: string) => `---
id: ${id}
genre: page
titre: Le gainage
url: https://exemple.org/gainage
cle: https://exemple.org/gainage
ajoutee: 2026-01-05
etat: triee
---
`;

it("dossiers absents : rien", async () => {
  expect(await loadRefTargets(root)).toEqual({ sources: [], savoir: [] });
});

it("rend les sources avec leurs gestes, sans les refusés, et les notes de savoir", async () => {
  await put("data/sources/gainage/source.md", source("gainage"));
  await put(
    "data/sources/gainage/fiche.md",
    `---
source: gainage
exercices:
  - { nom: Planche, statut: enrichit, slug: planche }
  - { nom: Pont, statut: refuse, slug: pont }
  - { nom: Inconnu, statut: nouveau }
---
`,
  );
  await put("data/sources/cassee/source.md", "rien");
  await put("data/savoir/sport/roue.md", "---\n---\n");
  await put("data/savoir/nutrition/eau.md", "---\n---\n");
  expect(await loadRefTargets(root)).toEqual({
    sources: [
      {
        id: "gainage",
        titre: "Le gainage",
        url: "https://exemple.org/gainage",
        exercices: ["planche"],
      },
    ],
    savoir: [
      { note: "sport/roue", titre: "Roue" },
      { note: "nutrition/eau", titre: "Eau" },
    ],
  });
});
