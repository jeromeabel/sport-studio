import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { conseilWarnings } from "../domain/conseil.ts";
import { MATERIEL_PATH, type Materiel } from "../domain/materiel.ts";
import type { Modele } from "../domain/modeles.ts";
import { hasFrontmatterComments } from "../domain/note.ts";
import { resolveSchedule } from "../domain/programme.ts";
import { PARCOURS_SLUG } from "../domain/parcours.ts";
import type { Regle } from "../domain/regles.ts";
import { newErrors } from "../domain/studio-edit.ts";
import { checkStudio, type Studio, type StudioFiles } from "../domain/studio.ts";
import type { RefTargets } from "../domain/refs.ts";
import type { PropositionNote } from "../domain/proposition.ts";
import { loadStudioFiles } from "./load.ts";
import { loadMateriel } from "./materiel.ts";
import { loadModeles } from "./modeles.ts";
import { loadRefTargets } from "./refs.ts";
import {
  loadJournalIndex,
  loadObjectifs,
  loadPropositions,
  loadRegles,
  type JournalRef,
} from "./propositions.ts";
import { countUnsent, readSent, sentState } from "./unsent.ts";

export type Kind =
  "exercise" | "seance" | "programme" | "conseil" | "repere" | "reponse" | "parcours";

export type BundleState = {
  builtAt: string;
  changed: { kind: Kind; slug: string; path: string; change: "modified" | "deleted" }[];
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
  /** Changements pas encore envoyés au téléphone ; `null` : aucun envoi connu. */
  unsent: number | null;
  /** Racine absolue du studio (lien `obsidian://open?path=`). */
  root: string;
  /** Matériel validé, pour le filtre ; aucun texte libre du profil ne sort ici. */
  materiel: { state: "absent" | "invalid" | "ok"; value: Materiel | null; version: string | null };
  objectifs: { id: string; texte: string }[];
  /** Règles du profil ; `pourquoi` ne sort que dans l'état du studio, jamais dans une erreur. */
  regles: { items: Regle[]; errors: string[] };
  modeles: { items: Modele[]; errors: string[] };
  /** Sources et savoir qu'une référence peut viser (titres seulement). */
  cibles: RefTargets;
};

/** `null` = suppression de la note. */
export type FileOp = { path: string; text: string | null };

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Chemin d'une note, relatif à la racine, séparateurs POSIX. */
export function notePath(kind: Kind, slug: string, priv = false): string {
  if (kind === "exercise") return `${priv ? "data/catalogue" : "catalogue"}/${slug}.md`;
  const dir = {
    seance: "data/seances",
    programme: "data/programmes",
    conseil: "data/conseils",
    repere: "data/reperes",
    reponse: "data/reponses",
    parcours: "data/parcours",
  }[kind];
  return `${dir}/${slug}.md`;
}

/** `checkStudio`, puis la résolution de chaque programme. */
function allErrors(files: StudioFiles): { studio: Studio; errors: string[] } {
  const { studio, errors } = checkStudio(files);
  const resolved = studio.programmes.flatMap((p) => resolveSchedule(p, studio.seances).errors);
  return { studio, errors: [...errors, ...resolved] };
}

const BUNDLE_PATH = "data/build/bundle.zip";
const SOURCES_PATH = "data/build/bundle-sources.json";

const kindOfPath = (path: string): Kind =>
  path.startsWith("data/seances/")
    ? "seance"
    : path.startsWith("data/programmes/")
      ? "programme"
      : path.startsWith("data/conseils/")
        ? "conseil"
        : path.startsWith("data/reperes/")
          ? "repere"
          : path.startsWith("data/reponses/")
            ? "reponse"
            : path.startsWith("data/parcours/")
              ? "parcours"
              : "exercise";

const mtimeOf = (file: string) =>
  stat(file).then(
    (s) => s.mtimeMs,
    (e: NodeJS.ErrnoException) => {
      if (e.code === "ENOENT") return null;
      throw e;
    },
  );

/** Nom d'une note ou d'un PNG sans extension ni suffixe de posture (règle de `load.ts`). */
const slugOfPath = (path: string): string => {
  const base = path.slice(path.lastIndexOf("/") + 1);
  return path.endsWith(".png") ? base.replace(/(-\d+)?\.png$/, "") : base.slice(0, -3);
};

/** Chemins lus pour le dernier bundle ; `null` si la liste est absente ou illisible. */
async function bundleSources(root: string): Promise<string[] | null> {
  try {
    const data = JSON.parse(await readFile(join(root, SOURCES_PATH), "utf8")) as {
      paths?: unknown;
    };
    return Array.isArray(data.paths) ? data.paths.filter((p) => typeof p === "string") : null;
  } catch {
    return null;
  }
}

/** Notes et PNG plus récents que `data/build/bundle.zip`, ou lus pour ce bundle et disparus. */
async function bundleState(root: string, files: StudioFiles): Promise<BundleState | null> {
  const built = await mtimeOf(join(root, BUNDLE_PATH));
  if (built === null) return null;
  const changed: BundleState["changed"] = [];
  for (const path of [...files.notes.map((n) => n.path), ...files.images]) {
    const m = await mtimeOf(join(root, path));
    if (m === null || m <= built) continue;
    changed.push({ kind: kindOfPath(path), slug: slugOfPath(path), path, change: "modified" });
  }
  const present = new Set([...files.notes.map((n) => n.path), ...files.images]);
  for (const path of (await bundleSources(root)) ?? []) {
    if (present.has(path) || (await mtimeOf(join(root, path))) !== null) continue;
    changed.push({ kind: kindOfPath(path), slug: slugOfPath(path), path, change: "deleted" });
  }
  return { builtAt: new Date(built).toISOString(), changed };
}

async function materielState(root: string): Promise<StudioState["materiel"]> {
  const { materiel, errors } = await loadMateriel(root);
  const version = await readFile(join(root, MATERIEL_PATH), "utf8").then(sha256, () => null);
  const state = materiel ? "ok" : errors.length > 0 ? "invalid" : "absent";
  return { state, value: materiel, version };
}

async function unsentCount(root: string, now: Date, files: StudioFiles): Promise<number | null> {
  const sent = await readSent(root);
  return sent && countUnsent(sent, await sentState(root, now, files));
}

export async function readState(root: string, now = new Date()): Promise<StudioState> {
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
    ...(studio.reperes ?? []).map((x) => notePath("repere", x.slug)),
    ...(studio.reponses ?? []).map((x) => `data/reponses/${x.slug}.md`),
    ...(studio.parcours ? [notePath("parcours", PARCOURS_SLUG)] : []),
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
    unsent: await unsentCount(root, now, files),
    root: resolve(root),
    materiel: await materielState(root),
    objectifs: ((await loadObjectifs(root)).objectifs ?? []).map(({ id, texte }) => ({
      id,
      texte,
    })),
    regles: await loadRegles(root, studio),
    modeles: await loadModeles(root),
    cibles: await loadRefTargets(root),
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
