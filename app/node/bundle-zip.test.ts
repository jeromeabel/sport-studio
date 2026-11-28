import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ vanish: false }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    readFile: async (...args: Parameters<typeof real.readFile>) => {
      if (hooks.vanish && String(args[0]).endsWith(".png")) {
        throw Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
      }
      return real.readFile(...args);
    },
  };
});

import { compileBundleZip } from "./bundle-zip.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "bundle-zip-"));
  await cp("app/test/fixtures/studio", root, { recursive: true });
});
afterEach(async () => {
  hooks.vanish = false;
  await rm(root, { recursive: true, force: true });
});

describe("compileBundleZip", () => {
  it("PNG disparu entre contrôle et lecture → erreur « PNG introuvable »", async () => {
    // le chargement lit les notes ; seule la lecture des PNG échoue ici
    hooks.vanish = true;
    const r = await compileBundleZip(root, "2026-11-28", "2026-11-28T00:00:00.000Z");
    expect("zip" in r).toBe(false);
    expect(r.errors.join("\n")).toMatch(/PNG introuvable/);
  });

  it("cas nominal : zip produit", async () => {
    hooks.vanish = false;
    const r = await compileBundleZip(root, "2026-11-28", "2026-11-28T00:00:00.000Z");
    expect("zip" in r).toBe(true);
  });
});
