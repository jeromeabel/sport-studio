import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ accessError: null as Error | null }));
vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...real,
    access: (...args: Parameters<typeof real.access>) =>
      hooks.accessError ? Promise.reject(hooks.accessError) : real.access(...args),
  };
});

import { compileToDisk } from "./compile-disk.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "compile-disk-"));
});
afterEach(async () => {
  hooks.accessError = null;
  await rm(root, { recursive: true, force: true });
});

describe("compileToDisk", () => {
  it("une erreur disque autre que ENOENT remonte telle quelle", async () => {
    hooks.accessError = Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    await expect(compileToDisk(root, new Date())).rejects.toThrow(/EACCES/);
  });

  it("rend les avertissements", async () => {
    await cp("app/test/fixtures/studio", root, { recursive: true });
    const r = await compileToDisk(root, new Date("2026-11-26T10:00:00Z"));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.warnings).toContain("data/seances/renfo-base.md : pas de « type » (icône absente)");
    }
  });
});
