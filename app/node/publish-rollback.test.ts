import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ failRm: false, breakRmOnWrite: false }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    rm: (...args: Parameters<typeof real.rm>) =>
      hooks.failRm ? Promise.reject(new Error("rm EBUSY")) : real.rm(...args),
  };
});
vi.mock("./write", () => ({
  writeFileAtomic: () => {
    hooks.failRm = hooks.breakRmOnWrite;
    return Promise.reject(new Error("écriture impossible"));
  },
}));

import { publishExercise } from "./publish";

const NOTE = `---
name: Pont fessier
type: renfo
zones: [dos]
postures:
  - { image: pont.png, label: Départ }
private: true
---
- Serrer les fessiers
`;

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "publish-rb-"));
  await mkdir(join(root, "data", "catalogue"), { recursive: true });
  await writeFile(join(root, "data/catalogue/pont.md"), NOTE);
  await writeFile(join(root, "data/catalogue/pont.png"), "png");
});
afterEach(async () => {
  hooks.failRm = false;
  hooks.breakRmOnWrite = false;
  const { rm: realRm } =
    await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  await realRm(root, { recursive: true, force: true });
});

describe("publishExercise : rollback", () => {
  it("écriture en échec : l'erreur d'origine remonte même si rm échoue, catalogue/ créé retiré", async () => {
    hooks.breakRmOnWrite = true;
    await expect(publishExercise(root, "pont")).rejects.toThrow("écriture impossible");
    expect(existsSync(join(root, "data/catalogue/pont.md"))).toBe(true);
    expect(await readFile(join(root, "data/catalogue/pont.png"), "utf8")).toBe("png");
  });

  it("catalogue/ créé pour l'occasion et vide → supprimé", async () => {
    await expect(publishExercise(root, "pont")).rejects.toThrow("écriture impossible");
    expect(existsSync(join(root, "catalogue"))).toBe(false);
  });
});
