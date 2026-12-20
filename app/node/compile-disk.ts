import { access, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { catalogueFaults } from "../domain/exercise-check.ts";
import { compileBundleZip } from "./bundle-zip.ts";
import { writeFileAtomic } from "./write.ts";

/** Date locale `AAAA-MM-JJ`. */
export const localDate = (d: Date): string =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n, i) => String(n).padStart(i === 0 ? 4 : 2, "0"))
    .join("-");

export type CompileResult =
  | { ok: true; path: string; bytes: number; count: number; warnings: string[] }
  | { ok: false; errors: string[] };

/** Compile le studio de `root` et écrit `data/build/bundle.zip` (rien d'écrit si erreur ou note non conforme, voir `pnpm exo:check`). */
export async function compileToDisk(root: string, now: Date): Promise<CompileResult> {
  const result = await compileBundleZip(
    root,
    localDate(now),
    now.toISOString(),
    (studio) => catalogueFaults(studio).lines,
  );
  if (!("zip" in result)) return { ok: false, errors: result.errors };

  const buildDir = join(root, "data", "build");
  await mkdir(buildDir, { recursive: true });
  const ignore = join(root, "data", ".gitignore");
  await access(ignore).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== "ENOENT") throw e;
    return writeFile(ignore, "build/\n");
  });
  await writeFileAtomic(join(buildDir, "bundle.zip"), result.zip);
  const sources = JSON.stringify({ paths: result.sources }, null, 2);
  await writeFileAtomic(join(buildDir, "bundle-sources.json"), new TextEncoder().encode(sources));
  return {
    ok: true,
    path: "data/build/bundle.zip",
    bytes: result.zip.length,
    count: result.count,
    warnings: result.warnings,
  };
}
