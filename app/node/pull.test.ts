import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Gio } from "./phone";
import { pullJournals } from "./pull";

const valid = JSON.stringify({
  format: 1,
  exportedAt: "2026-11-27T10:00:00Z",
  entries: [{ kind: "activity", id: "a", date: "2026-11-20", activity: "marche", label: "Marche" }],
});

/** Faux téléphone : `Download/` contient `files` ; `copy` écrit le contenu en local. */
function phone(files: Record<string, string>): Gio {
  return async ([cmd, a, b]) => {
    if (cmd === "list") {
      return a === "mtp://P/Download/"
        ? { ok: true, stdout: Object.keys(files).join("\n") }
        : { ok: false, stdout: "" };
    }
    if (cmd === "copy") {
      const name = decodeURIComponent(a.split("/").pop()!);
      await writeFile(b, files[name]);
      return { ok: true, stdout: "" };
    }
    return { ok: true, stdout: "" };
  };
}

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pull-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe("pullJournals", () => {
  it("un export invalide n'empêche pas les suivants", async () => {
    const gio = phone({ "journal-2026-11-01.json": "{tronqué", "journal-2026-11-27.json": valid });
    const r = await pullJournals(root, gio, "mtp://P/Download");
    expect(r.map((x) => [x.name, x.ok])).toEqual([
      ["journal-2026-11-01.json", false],
      ["journal-2026-11-27.json", true],
    ]);
    expect(r[0].message).toMatch(/JSON/);
    expect(await readdir(join(root, "data/journal"))).toEqual(["2026-11-20-marche-a.md"]);
  });

  it("rien sur le téléphone → liste vide", async () => {
    expect(await pullJournals(root, phone({}), "mtp://P/Download")).toEqual([]);
  });
});
