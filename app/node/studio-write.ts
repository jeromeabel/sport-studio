import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ZodError } from "zod";
import { ConseilFrontmatter } from "../domain/conseil.ts";
import { findLeaks } from "../domain/leaks.ts";
import { joinCues, parseNote, serializeNote } from "../domain/note.ts";
import { RepereFrontmatter } from "../domain/reperes.ts";
import { ExerciseFrontmatter, ProgrammeFrontmatter, SeanceFrontmatter } from "../domain/schema.ts";
import type { StudioFiles } from "../domain/studio.ts";
import { ParcoursList } from "../domain/parcours.ts";
import { notePath, sha256, type FileOp, type Kind } from "./studio-state.ts";
import { writeFileAtomic } from "./write.ts";

/** Lecture des requêtes et écriture des notes, partagées par les routes du studio. */
export type ApiResponse = {
  status: number;
  type: "json" | "png" | "zip";
  body: unknown | Uint8Array;
};

export const SLUG = /^[a-z0-9-]+$/;

/** Les réponses du coach s'écrivent avec le coach : pas d'éditeur au studio. */
export type EditKind = Exclude<Kind, "reponse">;
export const KINDS: readonly EditKind[] = [
  "exercise",
  "seance",
  "programme",
  "conseil",
  "repere",
  "parcours",
];
export const SCHEMAS = {
  exercise: ExerciseFrontmatter,
  seance: SeanceFrontmatter,
  programme: ProgrammeFrontmatter,
  conseil: ConseilFrontmatter,
  repere: RepereFrontmatter,
  parcours: ParcoursList,
} as const;

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const json = (body: unknown, status = 200): ApiResponse => ({ status, type: "json", body });

export type Json = Record<string, unknown>;
export const isRecord = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function parseBody(body: Uint8Array): Json {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new HttpError(400, "corps JSON invalide");
  }
  if (!isRecord(value)) throw new HttpError(400, "corps JSON : objet attendu");
  return value;
}

export function slugOf(v: unknown): string {
  if (typeof v !== "string" || !SLUG.test(v))
    throw new HttpError(400, "slug invalide (a-z, 0-9, -)");
  return v;
}

export function kindOf(v: unknown): EditKind {
  if (!KINDS.includes(v as EditKind))
    throw new HttpError(400, "kind : exercise, seance, programme, conseil, repere ou parcours");
  return v as EditKind;
}

export function optString(v: unknown, field: string): string {
  if (v === undefined) return "";
  if (typeof v !== "string") throw new HttpError(400, `${field} : texte attendu`);
  return v;
}

export function cuesOf(v: unknown): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((c) => typeof c === "string" && !c.includes("\n"))) {
    throw new HttpError(400, "cues : liste de textes d'une ligne attendue");
  }
  return v;
}

export const textAt = (files: StudioFiles, path: string) =>
  files.notes.find((n) => n.path === path)?.text;

export const notePaths = (kind: Kind, slug: string) =>
  kind === "exercise"
    ? [notePath(kind, slug, false), notePath(kind, slug, true)]
    : [notePath(kind, slug)];

/** Version : création (`null`) → aucune note de ce slug ; sinon `sha256` identique au disque. */
export function checkBase(
  files: StudioFiles,
  kind: Kind,
  slug: string,
  path: string,
  base: unknown,
) {
  if (base === null) {
    const taken = notePaths(kind, slug).find((p) => textAt(files, p) !== undefined);
    if (taken) throw new HttpError(409, `${taken} : existe déjà`);
    return;
  }
  if (typeof base !== "string") throw new HttpError(400, "base : version ou null attendu");
  const current = textAt(files, path);
  if (current === undefined) {
    const other = notePaths(kind, slug).find((p) => textAt(files, p) !== undefined);
    if (other) throw new HttpError(409, `${other} : la note est dans l'autre dossier`);
    throw new HttpError(404, `${path} : note introuvable`);
  }
  if (sha256(current) !== base) throw new HttpError(409, "note modifiée ailleurs, recharger");
}

export function fieldsOf(e: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of e.issues) {
    const key = issue.path.length === 0 ? "(racine)" : issue.path.join(".");
    fields[key] ??= issue.message;
  }
  return fields;
}

/** Chemin et texte de la note ; schéma, puis fuite (catalogue public) → 422. */
export function buildNote(
  kind: EditKind,
  slug: string,
  input: Json,
): { path: string; text: string } {
  const data = input.data;
  if (!isRecord(data)) throw new HttpError(400, "data : objet attendu");
  const body =
    kind === "exercise"
      ? joinCues(cuesOf(input.cues), optString(input.notes, "notes"))
      : optString(input.body, "body");
  const path = notePath(kind, slug, data.private === true);
  const text = serializeNote(data, body);
  const parsed = SCHEMAS[kind].safeParse(parseNote(text).data);
  if (!parsed.success) {
    throw new HttpError(422, `${path} : note invalide`, { fields: fieldsOf(parsed.error) });
  }
  if (path.startsWith("catalogue/")) {
    const leaks = findLeaks([{ path, content: text }]);
    if (leaks.length > 0) {
      throw new HttpError(422, `fuite vers le catalogue public refusée : ${leaks.join(" ; ")}`);
    }
  }
  return { path, text };
}

export function refuseNewErrors(errors: string[]) {
  if (errors.length > 0) throw new HttpError(422, errors.join("\n"), { errors });
}

export const writeText = async (root: string, path: string, text: string) => {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFileAtomic(join(root, path), new TextEncoder().encode(text));
};

/** `before` = texte d'origine de la note (absent = note nouvelle). */
export type WriteOp = FileOp & { before?: string };

/**
 * Écrit les notes dans l'ordre ; en cas d'échec, restaure les notes déjà écrites (ou supprime les
 * nouvelles). L'écriture qui échoue est atomique : l'original est intact, on ne le supprime jamais.
 */
export async function writeAll(root: string, ops: WriteOp[]) {
  const written: WriteOp[] = [];
  let failed: WriteOp | undefined;
  try {
    for (const op of ops) {
      failed = op;
      await writeText(root, op.path, op.text!);
      written.push(op);
    }
  } catch (e) {
    const restore = async (op: WriteOp, removeNew: boolean) => {
      try {
        if (op.before !== undefined) await writeText(root, op.path, op.before);
        else if (removeNew) await rm(join(root, op.path), { force: true });
      } catch {
        // on continue la restauration des autres notes ; l'erreur d'origine est relancée
      }
    };
    for (const op of written) await restore(op, true);
    if (failed) await restore(failed, false);
    throw e;
  }
}
