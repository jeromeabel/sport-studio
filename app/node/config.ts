import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

export const StudioConfig = z
  .object({
    /** Dossier où `pnpm backup` dépose les archives (disque externe, autre partition). */
    backupDir: z.string().min(1).optional(),
    /** URI gio du dossier `Download` du téléphone, si la détection automatique échoue. */
    phoneDir: z.string().min(1).optional(),
    /** Coffre `secondbrain` (lecture seule), source du skill `import-vault`. */
    vaultDir: z.string().min(1).optional(),
    sharePort: z.number().int().min(1024).max(65535).optional(),
  })
  .strict();
export type StudioConfig = z.infer<typeof StudioConfig>;

export const CONFIG_FILE = "studio.config.json";

/** Lit `studio.config.json` (gitignoré, facultatif) ; absent → `{}`. */
export async function loadConfig(root: string): Promise<StudioConfig> {
  let text: string;
  try {
    text = await readFile(join(root, CONFIG_FILE), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw e;
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${CONFIG_FILE} : JSON invalide`);
  }
  const r = StudioConfig.safeParse(data);
  if (!r.success) {
    const issues = r.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`);
    throw new Error(`${CONFIG_FILE} invalide : ${issues.join(" ; ")}`);
  }
  return r.data;
}
