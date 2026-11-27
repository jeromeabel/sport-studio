import { execFile } from "node:child_process";
import { access, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const pad = (n: number) => String(n).padStart(2, "0");

/** `sport-data-AAAA-MM-JJ-HHMMSS.tar.gz` (heure locale). */
export function backupName(d: Date): string {
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `sport-data-${date}-${time}.tar.gz`;
}

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

/** Archive `data/` (sans `data/build/`) vers `backupDir` ; jamais d'écrasement. */
export async function backupData(root: string, backupDir: string, now: Date): Promise<string> {
  if (!(await exists(join(root, "data")))) throw new Error("pas de dossier data/ à sauvegarder");
  const dirOk = await stat(backupDir).then(
    (s) => s.isDirectory(),
    () => false,
  );
  if (!dirOk) throw new Error(`dossier de sauvegarde introuvable : ${backupDir} (disque monté ?)`);
  const dest = join(backupDir, backupName(now));
  if (await exists(dest)) throw new Error(`${dest} existe déjà`);
  const tmp = `${dest}.part`;
  try {
    await run("tar", ["-czf", tmp, "--exclude=data/build", "-C", root, "data"]);
    await rename(tmp, dest);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  return dest;
}
