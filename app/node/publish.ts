import { access, copyFile, mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { findLeaks } from "../domain/leaks";
import { parseNote, serializeNote } from "../domain/note";
import { ExerciseFrontmatter, formatZodError } from "../domain/schema";
import { writeFileAtomic } from "./write";

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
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
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`slug invalide : ${slug}`);
  const source = `data/catalogue/${slug}.md`;
  const target = `catalogue/${slug}.md`;
  if (!(await exists(join(root, source)))) throw new Error(`${source} : note introuvable`);
  if (await exists(join(root, target))) {
    throw new Error(`${target} : existe déjà, publication refusée (${source} intact)`);
  }

  const note = parseNote(await readFile(join(root, source), "utf8"));
  const data = note.data;
  const body = stripMigrationLine(note.body);
  const content = serializeNote({ ...(data as object), private: false }, body);
  const parsed = ExerciseFrontmatter.safeParse(parseNote(content).data);
  if (!parsed.success) throw new Error(formatZodError(source, parsed.error).join("\n"));
  const leaks = findLeaks([{ path: target, content }]);
  if (leaks.length > 0) throw new Error(leaks.join("\n"));

  const images = [...new Set(parsed.data.postures.map((p) => p.image))];
  for (const image of images) {
    if (/[/\\]/.test(image))
      throw new Error(`${source} : image « ${image} » doit être un nom de fichier`);
    if (!(await exists(join(root, "data/catalogue", image)))) {
      throw new Error(`data/catalogue/${image} : PNG introuvable`);
    }
    if (await exists(join(root, "catalogue", image))) {
      throw new Error(`catalogue/${image} : existe déjà, publication refusée`);
    }
  }

  await mkdir(join(root, "catalogue"), { recursive: true });
  const copied: string[] = [];
  try {
    for (const image of images) {
      await copyFile(join(root, "data/catalogue", image), join(root, "catalogue", image));
      copied.push(image);
    }
    await writeFileAtomic(join(root, target), new TextEncoder().encode(content));
  } catch (e) {
    for (const image of copied) await rm(join(root, "catalogue", image), { force: true });
    throw e;
  }
  await rm(join(root, source));
  for (const image of images) await rm(join(root, "data/catalogue", image));
  const fm = parsed.data;
  return { body, dose: fm.dose, doseNote: fm.doseNote };
}
