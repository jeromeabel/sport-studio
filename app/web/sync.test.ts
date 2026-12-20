import { strToU8, zipSync } from "fflate";
import { expect, test, vi } from "vitest";
import type { JournalEntry } from "../domain/journal";
import { bundleFixture as b } from "../test/fixtures/bundle";
import { allowed, pickFolder, syncDeps, syncFolder, syncText, type SyncDir } from "./sync";

const json = (v: unknown) => strToU8(JSON.stringify(v));
const zip = (compiledAt: string) =>
  new Blob([
    zipSync({
      "manifest.json": json({ ...b.manifest, compiledAt }),
      "exos.json": json(b.exos),
      "seances.json": json(b.seances),
      "programme.json": json(b.programme),
      "conseils.json": json(b.conseils),
    }) as BlobPart,
  ]);
const entry: JournalEntry = {
  kind: "activity",
  id: "a1",
  date: "2026-11-25",
  activity: "marche",
  label: "Marche",
};

/** `onDisk` : ce que le téléphone garde vraiment du texte écrit. */
function folder(
  files: Record<string, Blob>,
  permission: PermissionState = "granted",
  onDisk: (text: string) => string = (text) => text,
) {
  const written: Record<string, string> = {};
  const dir: SyncDir = {
    name: "SportStudio",
    getFileHandle: async (name, o) => {
      if (!files[name] && !o?.create) throw new DOMException("absent", "NotFoundError");
      return {
        getFile: async () => (name in written ? new Blob([onDisk(written[name]!)]) : files[name]!),
        createWritable: async () => ({
          write: async (d) => void (written[name] = d),
          close: async () => undefined,
        }),
      };
    },
    queryPermission: async () => permission,
    requestPermission: vi.fn(async () => "granted" as const),
  };
  return { dir, written };
}
const run = (dir: SyncDir, over: Partial<Parameters<typeof syncFolder>[1]> = {}) => {
  const importFile = vi.fn(async () => ({ ok: true as const, summary: "", droppedAdjustments: 0 }));
  return syncFolder(dir, {
    compiledAt: "2026-11-01T00:00:00.000Z",
    journal: [entry],
    today: "2026-11-26",
    now: "2026-11-26T08:00:00.000Z",
    importFile,
    ...over,
  }).then((r) => ({ r, importFile }));
};

test("fichier plus récent : importé ; le journal est écrit au nom que `pnpm pull` cherche", async () => {
  const { dir, written } = folder({ "bundle.zip": zip("2026-11-20T00:00:00.000Z") });
  const { r, importFile } = await run(dir);
  expect(importFile).toHaveBeenCalledTimes(1);
  expect(JSON.parse(written["journal-2026-11-26.json"]!).entries).toHaveLength(1);
  expect(syncText(r)).toBe("Nouvelles séances importées · journal écrit (1 entrée).");
});

test("même fichier ou pas de fichier : rien d'importé", async () => {
  const same: Record<string, Blob>[] = [{ "bundle.zip": zip("2026-11-01T00:00:00.000Z") }, {}];
  for (const files of same) {
    const { r, importFile } = await run(folder(files).dir, { journal: [] });
    expect(importFile).not.toHaveBeenCalled();
    expect(syncText(r)).toBe("Séances déjà à jour · journal vide.");
  }
});

test.each([
  ["vide", () => ""],
  ["tronqué", (text: string) => text.slice(0, -1)],
])("journal relu %s : erreur, jamais « journal écrit »", async (_, onDisk) => {
  const { dir } = folder({}, "granted", onDisk);
  await expect(run(dir)).rejects.toThrow("Journal non écrit, réessaie.");
});

test("journal avec des accents : relu à la bonne taille", async () => {
  const { dir } = folder({});
  const { r } = await run(dir, { journal: [{ ...entry, label: "Marche à l'été — forêt" }] });
  expect(r.exported).toBe(1);
});

test("fichier daté du futur : refusé, le journal est écrit quand même", async () => {
  const { dir, written } = folder({ "bundle.zip": zip("2030-01-01T00:00:00.000Z") });
  const { r, importFile } = await run(dir);
  expect(importFile).not.toHaveBeenCalled();
  expect(r.imported).toMatchObject({ ok: false });
  expect(Object.keys(written)).toHaveLength(1);
  expect(syncText(r)).toContain("Séances refusées");
  // Quelques heures d'écart d'horloge : accepté.
  const near = await run(folder({ "bundle.zip": zip("2026-11-26T12:00:00.000Z") }).dir);
  expect(near.importFile).toHaveBeenCalledTimes(1);
});

test("accès : sans geste on ne demande jamais", async () => {
  const { dir } = folder({}, "prompt");
  expect(await allowed(dir, false)).toBe(false);
  expect(dir.requestPermission).not.toHaveBeenCalled();
  expect(await allowed(dir, true)).toBe(true);
});

test("choix fermé : `null`, pas d'erreur", async () => {
  const picker = syncDeps.picker;
  syncDeps.picker = () => () => Promise.reject(new DOMException("x", "AbortError"));
  expect(await pickFolder()).toBeNull();
  syncDeps.picker = picker;
});

test("le fichier garde les effacements, le compte ne dit que les entrées vives", async () => {
  const gone: JournalEntry = {
    kind: "note",
    id: "note-2026-11-25",
    date: "2026-11-25",
    text: "",
    updatedAt: "2026-11-25T09:00:00.000Z",
    removed: true,
  };
  const { dir, written } = folder({});
  const { r } = await run(dir, { journal: [entry, gone] });
  expect(JSON.parse(written["journal-2026-11-26.json"]!).entries).toHaveLength(2);
  expect(r.exported).toBe(1);
});
