import { describe, expect, it } from "vitest";
import { findPhoneDownload, listJournalExports, sendToPhone, type Gio } from "./phone.ts";

const MOUNTS = `Volume(0): SAMSUNG Android
  Type: GProxyVolume (GProxyVolumeMonitorMTP)
  Mount(0): SAMSUNG Android -> mtp://SAMSUNG_X/
Mount(1): mtp -> mtp://SAMSUNG_X/
`;

/** Faux gio : `tree` associe un URI de dossier à ses enfants ; journalise les appels. */
function fakeGio(tree: Record<string, string[]>, mounts = MOUNTS) {
  const calls: string[][] = [];
  const gio: Gio = async (args) => {
    calls.push(args);
    const [cmd, ...rest] = args;
    if (cmd === "mount") return { ok: true, stdout: mounts };
    if (cmd === "list") {
      const kids = tree[rest[0]];
      return kids
        ? { ok: true, stdout: kids.map((k) => `${k}\n`).join("") }
        : { ok: false, stdout: "" };
    }
    if (cmd === "info") return { ok: rest[0] in tree, stdout: "" };
    return { ok: true, stdout: "" };
  };
  return { gio, calls };
}

const ROOT = "mtp://SAMSUNG_X/";
const STORAGE = `${ROOT}Mémoire interne/`;
const ENC = `${ROOT}M%C3%A9moire%20interne/`;

describe("findPhoneDownload", () => {
  it("trouve Download dans un stockage du téléphone MTP", async () => {
    const { gio } = fakeGio({
      [ROOT]: ["Carte SD", "Mémoire interne"],
      [`${ROOT}Carte%20SD/`]: ["DCIM"],
      [ENC]: ["DCIM", "Download"],
    });
    expect(await findPhoneDownload(gio)).toBe(`${ENC}Download`);
  });

  it("aucun téléphone monté ou stockage illisible → null", async () => {
    expect(await findPhoneDownload(fakeGio({}, "").gio)).toBeNull();
    expect(await findPhoneDownload(fakeGio({ [ROOT]: [] }).gio)).toBeNull();
  });

  it("phoneDir configuré : utilisé s'il existe", async () => {
    const dir = `${STORAGE}Download`;
    expect(await findPhoneDownload(fakeGio({ [dir]: [] }).gio, dir)).toBe(dir);
    expect(await findPhoneDownload(fakeGio({}).gio, dir)).toBeNull();
    expect(await findPhoneDownload(fakeGio({ [dir]: [] }).gio, `${dir}/`)).toBe(dir);
  });
});

describe("sendToPhone", () => {
  it("crée SportStudio, retire l'ancien bundle, copie", async () => {
    const { gio, calls } = fakeGio({});
    await sendToPhone(gio, "mtp://P/Download", "/r/data/build/bundle.zip");
    expect(calls).toEqual([
      ["mkdir", "-p", "mtp://P/Download/SportStudio"],
      ["remove", "-f", "mtp://P/Download/SportStudio/bundle.zip"],
      ["copy", "/r/data/build/bundle.zip", "mtp://P/Download/SportStudio/bundle.zip"],
    ]);
  });

  it("copie en échec → erreur", async () => {
    const gio: Gio = async (args) => ({ ok: args[0] !== "copy", stdout: "", stderr: "refusé" });
    await expect(sendToPhone(gio, "mtp://P/Download", "/b.zip")).rejects.toThrow(/refusé/);
  });
});

describe("listJournalExports", () => {
  it("journal-*.json de Download et Download/SportStudio, triés", async () => {
    const { gio } = fakeGio({
      "mtp://P/Download/": ["photo.jpg", "journal-2026-11-25.json", "journal-x.txt", "SportStudio"],
      "mtp://P/Download/SportStudio/": ["bundle.zip", "journal-2026-11-20.json"],
    });
    expect(await listJournalExports(gio, "mtp://P/Download")).toEqual([
      {
        name: "journal-2026-11-20.json",
        uri: "mtp://P/Download/SportStudio/journal-2026-11-20.json",
      },
      { name: "journal-2026-11-25.json", uri: "mtp://P/Download/journal-2026-11-25.json" },
    ]);
  });
});
