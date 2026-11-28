import { constants } from "node:fs";
import { access, copyFile, mkdir, readFile, rm, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { findLeaks } from "../domain/leaks.ts";
import { parseNote, serializeNote } from "../domain/note.ts";
import { ExerciseFrontmatter, formatZodError } from "../domain/schema.ts";
import { writeFileAtomic } from "./write.ts";

/** Erreur de publication ; `status` = code HTTP correspondant. */
export class PublishError extends Error {
  constructor(
    message: string,
    readonly status: 404 | 409 | 422 | 500,
  ) {
    super(message);
    this.name = "PublishError";
  }
}

/** Absent → `false` ; toute autre erreur disque (EACCES…) remonte. */
const exists = (path: string) =>
  access(path).then(
    () => true,
    (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return false;
      throw e;
    },
  );

const MIGRATION_LINE = /^Migré du vault le .*$/;

/** Retire la ligne de provenance de la migration (et la ligne vide qu'elle laisse). */
export function stripMigrationLine(body: string): string {
  const lines = body.split("\n");
  const i = lines.findIndex((l) => MIGRATION_LINE.test(l));
  if (i < 0) return body;
  const rest = lines.filter((_, j) => j !== i);
  if (rest[i] === "" && (i === 0 || rest[i - 1] === "")) rest.splice(i, 1);
  else if (rest[i] === undefined && rest[i - 1] === "") rest.pop();
  return rest.join("\n");
}

/**
 * Publie `data/catalogue/<slug>.md` (+ PNG) vers `catalogue/` avec `private: false`.
 * Toutes les vérifications précèdent tout déplacement ; les originaux sont supprimés en dernier.
 */
export async function publishExercise(
  root: string,
  slug: string,
): Promise<{ body: string; dose?: unknown; doseNote?: unknown }> {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new PublishError(`slug invalide : ${slug}`, 422);
  const source = `data/catalogue/${slug}.md`;
  const target = `catalogue/${slug}.md`;
  if (!(await exists(join(root, source))))
    throw new PublishError(`${source} : note introuvable`, 404);
  if (await exists(join(root, target))) {
    throw new PublishError(`${target} : existe déjà, publication refusée (${source} intact)`, 409);
  }

  const note = parseNote(await readFile(join(root, source), "utf8"));
  const data = note.data;
  const body = stripMigrationLine(note.body);
  const content = serializeNote({ ...data, private: false }, body);
  const parsed = ExerciseFrontmatter.safeParse(parseNote(content).data);
  if (!parsed.success) throw new PublishError(formatZodError(source, parsed.error).join("\n"), 422);
  const leaks = findLeaks([{ path: target, content }]);
  if (leaks.length > 0) throw new PublishError(leaks.join("\n"), 422);

  const images = [...new Set(parsed.data.postures.map((p) => p.image))];
  for (const image of images) {
    if (/[/\\]/.test(image))
      throw new PublishError(`${source} : image « ${image} » doit être un nom de fichier`, 422);
    if (!(await exists(join(root, "data/catalogue", image)))) {
      throw new PublishError(`data/catalogue/${image} : PNG introuvable`, 422);
    }
    if (await exists(join(root, "catalogue", image))) {
      throw new PublishError(`catalogue/${image} : existe déjà, publication refusée`, 409);
    }
  }

  const createdDir = (await mkdir(join(root, "catalogue"), { recursive: true })) !== undefined;
  const copied: string[] = [];
  try {
    for (const image of images) {
      copied.push(image); // avant la copie : une copie partielle est retirée aussi
      await copyFile(
        join(root, "data/catalogue", image),
        join(root, "catalogue", image),
        constants.COPYFILE_EXCL,
      ).catch((e: NodeJS.ErrnoException) => {
        // Fichier déjà là (course) : il n'est pas le nôtre, on n'y touche pas au retour arrière.
        if (e.code === "EEXIST") copied.pop();
        throw e;
      });
    }
    await writeFileAtomic(join(root, target), new TextEncoder().encode(content));
  } catch (e) {
    for (const image of copied) {
      await rm(join(root, "catalogue", image), { force: true }).catch(() => {});
    }
    if (createdDir) await rmdir(join(root, "catalogue")).catch(() => {});
    throw e;
  }
  // La copie publique est complète : en cas d'échec ici, on ne la retire pas (rien ne doit se perdre),
  // on nomme le fichier resté dans data/catalogue/ pour qu'il soit supprimé à la main.
  for (const leftover of [source, ...images.map((i) => `data/catalogue/${i}`)]) {
    await rm(join(root, leftover)).catch((e: unknown) => {
      throw new PublishError(
        `${target} publié, mais ${leftover} n'a pas pu être supprimé (${e instanceof Error ? e.message : String(e)}) : supprimez-le à la main`,
        500,
      );
    });
  }
  const fm = parsed.data;
  return { body, dose: fm.dose, doseNote: fm.doseNote };
}
