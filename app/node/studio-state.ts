import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { conseilWarnings } from "../domain/conseil.ts";
import { hasFrontmatterComments } from "../domain/note.ts";
import { resolveSchedule } from "../domain/programme.ts";
import { newErrors } from "../domain/studio-edit.ts";
import { checkStudio, type Studio, type StudioFiles } from "../domain/studio.ts";
import type { PropositionNote } from "../domain/proposition.ts";
import { loadStudioFiles } from "./load.ts";
import { loadJournalIndex, loadPropositions, type JournalRef } from "./propositions.ts";

export type Kind = "exercise" | "seance" | "programme" | "conseil";

export type BundleState = {
  builtAt: string;
  changed: { kind: Kind; slug: string; path: string }[];
};

export type StudioState = {
  studio: Studio;
  errors: string[];
  /** Avertissements non bloquants (conseils sur une étape en prudence). */
  warnings: string[];
  invalid: { path: string; text: string; errors: string[] }[];
  versions: Record<string, string>;
  comments: Record<string, boolean>;
  propositions: PropositionNote[];
  journal: JournalRef[];
  /** Dernier `bundle.zip` et notes modifiées depuis ; `null` = jamais compilé. */
  bundle: BundleState | null;
  /** Racine absolue du studio (lien `obsidian://open?path=`). */
  root: string;
};

/** `null` = suppression de la note. */
export type FileOp = { path: string; text: string | null };

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Chemin d'une note, relatif à la racine, séparateurs POSIX. */
export function notePath(kind: Kind, slug: string, priv = false): string {
  if (kind === "exercise") return `${priv ? "data/catalogue" : "catalogue"}/${slug}.md`;
  const dir = { seance: "data/seances", programme: "data/programmes", conseil: "data/conseils" }[
    kind
  ];
  return `${dir}/${slug}.md`;
}

/** `checkStudio`, puis la résolution de chaque programme. */
function allErrors(files: StudioFiles): { studio: Studio; errors: string[] } {
  const { studio, errors } = checkStudio(files);
  const resolved = studio.programmes.flatMap((p) => resolveSchedule(p, studio.seances).errors);
  return { studio, errors: [...errors, ...resolved] };
}

const BUNDLE_PATH = "data/build/bundle.zip";

const kindOfPath = (path: string): Kind =>
  path.startsWith("data/seances/")
    ? "seance"
    : path.startsWith("data/programmes/")
      ? "programme"
      : path.startsWith("data/conseils/")
        ? "conseil"
        : "exercise";

const mtimeOf = (file: string) =>
  stat(file).then(
    (s) => s.mtimeMs,
    (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return null;
      throw e;
    },
  );

/** Notes plus récentes que `data/build/bundle.zip` (comparaison de dates de modification). */
async function bundleState(root: string, files: StudioFiles): Promise<BundleState | null> {
  const built = await mtimeOf(join(root, BUNDLE_PATH));
  if (built === null) return null;
  const changed: BundleState["changed"] = [];
  for (const { path } of files.notes) {
    const m = await mtimeOf(join(root, path));
    if (m === null || m <= built) continue;
    changed.push({ kind: kindOfPath(path), slug: path.slice(path.lastIndexOf("/") + 1, -3), path });
  }
  return { builtAt: new Date(built).toISOString(), changed };
}

export async function readState(root: string): Promise<StudioState> {
  const files = await loadStudioFiles(root);
  const { studio, errors } = allErrors(files);
  const invalid: StudioState["invalid"] = [];
  const versions: Record<string, string> = {};
  const comments: Record<string, boolean> = {};
  const loaded = new Set([
    ...studio.exercises.map((e) => notePath("exercise", e.slug, e.private)),
    ...studio.seances.map((x) => notePath("seance", x.slug)),
    ...studio.programmes.map((x) => notePath("programme", x.slug)),
    ...studio.conseils.map((x) => notePath("conseil", x.slug)),
  ]);
  for (const note of files.notes) {
    versions[note.path] = sha256(note.text);
    comments[note.path] = hasFrontmatterComments(note.text);
    if (loaded.has(note.path)) continue;
    const own = errors.filter((e) => e.includes(note.path));
    invalid.push({
      path: note.path,
      text: note.text,
      errors: own.length > 0 ? own : checkStudio({ notes: [note], images: files.images }).errors,
    });
  }
  const propositions = await loadPropositions(root, studio);
  for (const p of propositions) versions[p.path] = sha256(p.text);
  const journal = await loadJournalIndex(root);
  return {
    studio,
    errors,
    warnings: conseilWarnings(studio),
    invalid,
    versions,
    comments,
    propositions,
    journal,
    bundle: await bundleState(root, files),
    root: resolve(root),
  };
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
