import { execFile } from "node:child_process";
import { access, chmod, mkdir, realpath, rename, rm, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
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

/** Dossiers refaits par une commande (`compile`, `captures`, `pdf`) : hors de l'archive. */
const REGENERATED = ["data/build", "data/captures", "data/pdf"];

/** Dossier par défaut quand `backupDir` n'est pas réglé : hors du dépôt, sur le même disque. */
export const defaultBackupDir = (home: string) => join(home, "Sauvegardes", "sport-studio");

/**
 * Sauvegarde vers `backupDir`, ou vers le dossier par défaut (créé au besoin) s'il n'est pas réglé.
 * Un `backupDir` réglé mais absent est refusé : c'est un disque non monté, pas un dossier à créer.
 */
export async function runBackup(
  root: string,
  { backupDir, home, now }: { backupDir?: string | undefined; home: string; now: Date },
): Promise<{ path: string; byDefault: boolean }> {
  if (backupDir) return { path: await backupData(root, backupDir, now), byDefault: false };
  const dir = defaultBackupDir(home);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  return { path: await backupData(root, dir, now), byDefault: true };
}

/** Archive `data/` (sans les dossiers refaits par une commande) vers `backupDir` ; jamais d'écrasement. */
export async function backupData(root: string, backupDir: string, now: Date): Promise<string> {
  if (!(await exists(join(root, "data")))) throw new Error("pas de dossier data/ à sauvegarder");
  if (!isAbsolute(backupDir))
    throw new Error(`backupDir doit être un chemin absolu : ${backupDir}`);
  const dirOk = await stat(backupDir).then(
    (s) => s.isDirectory(),
    () => false,
  );
  if (!dirOk) throw new Error(`dossier de sauvegarde introuvable : ${backupDir} (disque monté ?)`);
  const rel = relative(await realpath(root), await realpath(backupDir));
  const outside = rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel);
  if (!outside) {
    throw new Error(
      `backupDir est dans le dépôt (public) : choisir un disque ou dossier hors dépôt`,
    );
  }
  const dest = join(backupDir, backupName(now));
  if (await exists(dest)) throw new Error(`${dest} existe déjà`);
  const tmp = `${dest}.part`;
  try {
    const excludes = REGENERATED.map((d) => `--exclude=${d}`);
    await run("tar", ["-czf", tmp, "--anchored", ...excludes, "-C", root, "data"]);
    await chmod(tmp, 0o600);
    await rename(tmp, dest);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  return dest;
}
