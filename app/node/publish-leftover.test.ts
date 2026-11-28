import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ failOn: "" }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    rm: (...args: Parameters<typeof real.rm>) =>
      hooks.failOn && String(args[0]).endsWith(hooks.failOn)
        ? Promise.reject(new Error("rm EBUSY"))
        : real.rm(...args),
  };
});

import { PublishError, publishExercise } from "./publish.ts";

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
  root = await mkdtemp(join(tmpdir(), "publish-left-"));
  await mkdir(join(root, "data", "catalogue"), { recursive: true });
  await writeFile(join(root, "data/catalogue/pont.md"), NOTE);
  await writeFile(join(root, "data/catalogue/pont.png"), "png");
});
afterEach(async () => {
  hooks.failOn = "";
  const real = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
  await real.rm(root, { recursive: true, force: true });
});

describe("publishExercise : originaux non supprimables", () => {
  it.each(["data/catalogue/pont.md", "data/catalogue/pont.png"])(
    "rm de %s en échec → 500 nommant le fichier, copie publique conservée",
    async (leftover) => {
      hooks.failOn = leftover;
      const err = await publishExercise(root, "pont").catch((e: unknown) => e);
      expect(err).toBeInstanceOf(PublishError);
      expect((err as PublishError).status).toBe(500);
      expect((err as PublishError).message).toContain(leftover);
      expect(existsSync(join(root, "catalogue/pont.md"))).toBe(true);
      expect(existsSync(join(root, "catalogue/pont.png"))).toBe(true);
    },
  );
});
