import { execFile } from "node:child_process";

export type GioResult = { ok: boolean; stdout: string; stderr?: string };
/** Lance `gio <args>` ; injectable pour les tests. */
export type Gio = (args: string[]) => Promise<GioResult>;

export const realGio: Gio = (args) =>
  new Promise((resolve) => {
    execFile("gio", args, { timeout: 60_000 }, (err, stdout, stderr) =>
      resolve({ ok: !err, stdout: String(stdout), stderr: String(stderr || err?.message || "") }),
    );
  });

export const PHONE_SUBDIR = "SportStudio";
export const BUNDLE_NAME = "bundle.zip";

const lines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

async function list(gio: Gio, uri: string): Promise<string[] | null> {
  const r = await gio(["list", uri.endsWith("/") ? uri : `${uri}/`]);
  return r.ok ? lines(r.stdout) : null;
}

/**
 * Dossier `Download` du téléphone (URI gio) : `phoneDir` s'il est donné et existe, sinon le premier
 * stockage d'un appareil MTP monté qui contient `Download`. Null si introuvable.
 */
export async function findPhoneDownload(gio: Gio, phoneDir?: string): Promise<string | null> {
  if (phoneDir !== undefined) {
    const dir = phoneDir.replace(/\/+$/, "");
    return (await gio(["info", dir])).ok ? dir : null;
  }
  const mounts = await gio(["mount", "-l"]);
  if (!mounts.ok) return null;
  const roots = [...new Set([...mounts.stdout.matchAll(/->\s*(mtp:\/\/\S+)/g)].map((m) => m[1]))];
  for (const raw of roots) {
    const root = raw.endsWith("/") ? raw : `${raw}/`;
    for (const storage of (await list(gio, root)) ?? []) {
      const uri = `${root}${encodeURIComponent(storage)}/`;
      if ((await list(gio, uri))?.includes("Download")) return `${uri}Download`;
    }
  }
  return null;
}

/** Copie le bundle vers `Download/SportStudio/bundle.zip` (l'ancien est remplacé). */
export async function sendToPhone(gio: Gio, download: string, bundlePath: string): Promise<string> {
  const dir = `${download}/${PHONE_SUBDIR}`;
  const dest = `${dir}/${BUNDLE_NAME}`;
  await gio(["mkdir", "-p", dir]);
  await gio(["remove", "-f", dest]);
  const r = await gio(["copy", bundlePath, dest]);
  if (!r.ok) throw new Error(`copie vers le téléphone refusée : ${r.stderr ?? ""}`.trim());
  return dest;
}

export type PhoneFile = { name: string; uri: string };

const JOURNAL_FILE = /^journal-.*\.json$/;

/** Exports de journal dans `Download/` et `Download/SportStudio/`, triés par nom. */
export async function listJournalExports(gio: Gio, download: string): Promise<PhoneFile[]> {
  const found: PhoneFile[] = [];
  for (const dir of [`${download}/`, `${download}/${PHONE_SUBDIR}/`]) {
    for (const name of (await list(gio, dir)) ?? []) {
      if (JOURNAL_FILE.test(name)) found.push({ name, uri: `${dir}${encodeURIComponent(name)}` });
    }
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
}

/** Copie un fichier du téléphone vers un chemin local. */
export async function copyFromPhone(gio: Gio, uri: string, localPath: string): Promise<void> {
  const r = await gio(["copy", uri, localPath]);
  if (!r.ok) throw new Error(`copie depuis le téléphone refusée : ${r.stderr ?? ""}`.trim());
}
