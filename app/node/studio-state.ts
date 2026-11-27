import { createHash } from "node:crypto";
import { hasFrontmatterComments } from "../domain/note";
import { resolveSchedule } from "../domain/programme";
import { newErrors } from "../domain/studio-edit";
import { checkStudio, type Studio, type StudioFiles } from "../domain/studio";
import { loadStudioFiles } from "./load";

export type Kind = "exercise" | "seance" | "programme";

export type StudioState = {
  studio: Studio;
  errors: string[];
  invalid: { path: string; text: string; errors: string[] }[];
  versions: Record<string, string>;
  comments: Record<string, boolean>;
};

/** `null` = suppression de la note. */
export type FileOp = { path: string; text: string | null };

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Chemin d'une note, relatif à la racine, séparateurs POSIX. */
export function notePath(kind: Kind, slug: string, priv = false): string {
  if (kind === "exercise") return `${priv ? "data/catalogue" : "catalogue"}/${slug}.md`;
  return `${kind === "seance" ? "data/seances" : "data/programmes"}/${slug}.md`;
}

/** `checkStudio`, puis la résolution de chaque programme. */
function allErrors(files: StudioFiles): { studio: Studio; errors: string[] } {
  const { studio, errors } = checkStudio(files);
  const resolved = studio.programmes.flatMap((p) => resolveSchedule(p, studio.seances).errors);
  return { studio, errors: [...errors, ...resolved] };
}

const isEmpty = (s: Studio) => s.exercises.length + s.seances.length + s.programmes.length === 0;

export async function readState(root: string): Promise<StudioState> {
  const files = await loadStudioFiles(root);
  const { studio, errors } = allErrors(files);
  const invalid: StudioState["invalid"] = [];
  const versions: Record<string, string> = {};
  const comments: Record<string, boolean> = {};
  for (const note of files.notes) {
    versions[note.path] = sha256(note.text);
    comments[note.path] = hasFrontmatterComments(note.text);
    const alone = checkStudio({ notes: [note], images: files.images });
    if (alone.errors.length > 0 && isEmpty(alone.studio)) {
      invalid.push({ path: note.path, text: note.text, errors: alone.errors });
    }
  }
  return { studio, errors, invalid, versions, comments };
}

/** Erreurs que l'état obtenu après `ops` introduit et que l'état actuel n'avait pas. */
export function checkFuture(
  files: StudioFiles,
  ops: FileOp[],
  images: { add?: string[]; remove?: string[] } = {},
): string[] {
  const notes = new Map(files.notes.map((n) => [n.path, n.text]));
  for (const op of ops) {
    if (op.text === null) notes.delete(op.path);
    else notes.set(op.path, op.text);
  }
  const future: StudioFiles = {
    notes: [...notes].map(([path, text]) => ({ path, text })),
    images: new Set(
      [...files.images, ...(images.add ?? [])].filter((i) => !images.remove?.includes(i)),
    ),
  };
  return newErrors(allErrors(files).errors, allErrors(future).errors);
}
