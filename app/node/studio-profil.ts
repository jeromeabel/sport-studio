import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isMap, isSeq, type Document } from "yaml";
import { Materiel, MATERIEL_PATH } from "../domain/materiel.ts";
import { Fiche, FICHE_PATH, parseFiche } from "../domain/fiche.ts";
import { addDatedLine, addPart, replacePart, splitParts } from "../domain/note-parts.ts";
import { editFrontmatter, NoteError, parseNote, rawHeader } from "../domain/note.ts";
import { OBJECTIFS_PATH, ObjectifsFrontmatter, type Objectif } from "../domain/profil.ts";
import { checkStudio } from "../domain/studio.ts";
import { loadStudioFiles } from "./load.ts";
import { loadParsedPropositions } from "./propositions.ts";
import { checkFuture, notePath, readState, sha256, type StudioState } from "./studio-state.ts";
import {
  fieldsOf,
  HttpError,
  isRecord,
  json,
  refuseNewErrors,
  textAt,
  writeAll,
  type ApiResponse,
  type Json,
  type WriteOp,
} from "./studio-write.ts";

/** Notes du profil ouvertes au studio, en liste fermée : jamais un chemin venu du navigateur. */
export const PROFIL_NOTES = [
  "materiel",
  "objectifs",
  "points-faibles",
  "contexte",
  "historique-medical",
  "avis-soignants",
] as const;
export type ProfilName = (typeof PROFIL_NOTES)[number];

/** Titre d'une note créée au premier enregistrement. */
const TITLES: Record<ProfilName, string> = {
  materiel: "Matériel",
  objectifs: "Objectifs",
  "points-faibles": "Points faibles",
  contexte: "Contexte",
  "historique-medical": "Historique médical",
  "avis-soignants": "Avis de soignants",
};

type Head = { name: ProfilName; present: boolean; version: string | null };
export type ProfilList = { notes: Head[] };
/** `data: null` avec `error` : note illisible, à corriger dans Obsidian (jamais écrasée). */
type WithData<T> = Head & { data: T | null; body: string; error?: string };
export type MaterielNote = WithData<Materiel>;
export type ObjectifsNote = WithData<{ objectifs: Objectif[] }>;
export type TextNote = Head & { text: string };
export type ProfilNote = MaterielNote | ObjectifsNote | TextNote;
export type ProfilEdit =
  | { kind: "part"; index: number; text: string }
  | { kind: "add"; title: string; text: string }
  | { kind: "line"; index: number; date: string; text: string };
export type ProfilSaved<N extends ProfilNote = ProfilNote> = { note: N; state: StudioState };

const MAX_NOTE = 1024 * 1024;
const STALE = "note modifiée ailleurs, recharger";
const UNREADABLE = "Note illisible : à corriger dans Obsidian.";

const pathOf = (name: ProfilName) => `data/profil/${name}.md`;

function nameOf(v: string): ProfilName {
  const name = PROFIL_NOTES.find((n) => n === v);
  if (!name) throw new HttpError(404, "note inconnue");
  return name;
}

/** BOM gardé : la version et le texte sont ceux du disque. */
function decode(bytes: Uint8Array, status: number): string {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new HttpError(status, "texte refusé : pas en UTF-8");
  }
}

const readRaw = (root: string, name: ProfilName) => readText(root, pathOf(name));

async function readText(root: string, path: string): Promise<string | null> {
  const bytes = await readFile(join(root, path)).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    throw new HttpError(500, `${path} : illisible`);
  });
  if (bytes === null) return null;
  if (bytes.length > MAX_NOTE) throw new HttpError(413, "note trop longue (1 Mo maximum)");
  return decode(bytes, 422);
}

const SCHEMAS = { materiel: Materiel, objectifs: ObjectifsFrontmatter };

/** L'erreur ne cite jamais la note : le message YAML en montrerait un extrait. */
function structured(name: "materiel" | "objectifs", raw: string) {
  try {
    const { data, body } = parseNote(raw);
    const r = SCHEMAS[name].safeParse(data);
    return r.success ? { data: r.data, body } : { data: null, body, error: UNREADABLE };
  } catch (e) {
    if (e instanceof NoteError) return { data: null, body: "", error: UNREADABLE };
    throw e;
  }
}

function noteOf(name: ProfilName, raw: string | null): ProfilNote {
  const head: Head = { name, present: raw !== null, version: raw === null ? null : sha256(raw) };
  if (name !== "materiel" && name !== "objectifs") return { ...head, text: raw ?? "" };
  if (raw === null) return { ...head, data: null, body: "" };
  return { ...head, ...structured(name, raw) } as ProfilNote;
}

/** Fiche de la page Profil : écrite depuis la page, à la main ou par le coach. */
export type FicheNote = {
  present: boolean;
  version: string | null;
  data: Fiche | null;
  error: string | null;
};
async function ficheNote(root: string): Promise<FicheNote> {
  const raw = await readText(root, FICHE_PATH);
  return ficheOf(raw);
}
function ficheOf(raw: string | null): FicheNote {
  if (raw === null) return { present: false, version: null, data: null, error: null };
  const { fiche, error } = parseFiche(raw);
  return { present: true, version: sha256(raw), data: fiche, error };
}

/** Seules les rubriques changées sont réécrites : commentaires et texte libre restent. */
async function putFiche(root: string, bytes: Uint8Array): Promise<ApiResponse> {
  const input = bodyOf(bytes);
  const raw = await readText(root, FICHE_PATH);
  if (input.version !== (raw === null ? null : sha256(raw))) throw new HttpError(409, STALE);
  const parsed = Fiche.safeParse(input.data);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => i.path.join(".")))];
    // Le message zod citerait la valeur : seul l'endroit fautif part.
    throw new HttpError(422, "fiche invalide", {
      fields: Object.fromEntries(fields.map((f) => [f, "à corriger"])),
    });
  }
  const before = raw === null ? null : parseFiche(raw).fiche;
  if (raw !== null && !before) throw new HttpError(422, UNREADABLE);
  const text = editFrontmatter(raw ?? "---\n{}\n---\n", (doc) => {
    for (const key of Object.keys(Fiche.shape) as (keyof Fiche)[]) {
      const next = parsed.data[key];
      if (isDeepStrictEqual(next, before?.[key])) continue;
      if (next === undefined) doc.delete(key);
      else doc.set(key, doc.createNode(next));
    }
  });
  if (!parseFiche(text).fiche) throw new HttpError(422, UNREADABLE);
  if (new TextEncoder().encode(text).length > MAX_NOTE) {
    throw new HttpError(413, "note trop longue (1 Mo maximum)");
  }
  await writeAll(root, [{ path: FICHE_PATH, text, before: raw ?? undefined }]);
  return json(ficheOf(text));
}

async function listNotes(root: string): Promise<ProfilList> {
  const notes: Head[] = [];
  for (const name of PROFIL_NOTES) {
    const bytes = await readFile(join(root, pathOf(name))).catch(() => null);
    const version = bytes && sha256(bytes.toString("utf8"));
    notes.push({ name, present: bytes !== null, version });
  }
  return { notes };
}

const LONE_SURROGATE = /\p{Surrogate}/u;

function textOf(v: unknown, field: string): string {
  if (typeof v !== "string") throw new HttpError(400, `${field} : texte attendu`);
  if (LONE_SURROGATE.test(v)) throw new HttpError(400, `${field} : caractère invalide`);
  return v;
}

function editOf(v: unknown): ProfilEdit {
  if (!isRecord(v)) throw new HttpError(400, "edit : objet attendu");
  const text = textOf(v.text, "text");
  if (v.kind === "add") return { kind: "add", title: textOf(v.title, "title"), text };
  const index = v.index;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0) {
    throw new HttpError(400, "index : numéro de partie attendu");
  }
  if (v.kind === "part") return { kind: "part", index, text };
  if (v.kind !== "line") throw new HttpError(400, "edit : part, add ou line");
  const date = textOf(v.date, "date");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, "date : AAAA-MM-JJ attendu");
  return { kind: "line", index, date, text };
}

function editText(name: ProfilName, raw: string | null, edit: ProfilEdit): string {
  const text = raw ?? `# ${TITLES[name]}\n`;
  if (edit.kind === "add") return addPart(text, edit.title, edit.text);
  if (edit.kind === "line") return addDatedLine(text, edit.index, edit.date, edit.text);
  const next = replacePart(text, edit.index, edit.text);
  if (name === "avis-soignants" && splitParts(next).length < splitParts(text).length) {
    throw new HttpError(422, "Un avis de soignant ne se retire pas ici.");
  }
  return next;
}

/** En-tête modifié en place, texte libre remplacé seulement s'il a changé. */
function editNote(raw: string, input: string, edit: (doc: Document) => void): string {
  const body = input.replace(/\r\n?/g, "\n");
  const next = editFrontmatter(raw, edit);
  if (parseNote(next).body === body) return next;
  const header = rawHeader(next);
  const eol = /\r\n/.test(header) ? "\r\n" : "\n";
  const gap = body !== "" && !header.endsWith("\n") ? eol : "";
  const text = header + gap + body.replace(/\n/g, eol);
  // Dernière garde : ce qui part sur le disque se relit tel qu'il a été saisi.
  if (parseNote(text).body !== body) throw new HttpError(422, UNREADABLE);
  return text;
}

/** Objectifs changés dans leur liste : les lignes gardées gardent leurs commentaires. */
function setObjectifs(doc: Document, next: readonly Objectif[]): void {
  const seq = doc.get("objectifs");
  if (!isSeq(seq) || seq.items.length === 0) {
    doc.set("objectifs", doc.createNode(next));
    return;
  }
  const old = seq.items.filter(isMap);
  seq.items = next.map((o) => {
    const item = old.find((m) => m.get("id") === o.id);
    if (!item) return doc.createNode(o);
    for (const key of ["texte", "rang", "indicateur"] as const) {
      if (o[key] === undefined) item.delete(key);
      else if (item.get(key) !== o[key]) item.set(key, o[key]);
    }
    return item;
  });
}

function readable(name: "materiel" | "objectifs", raw: string) {
  const note = structured(name, raw);
  if (note.data === null) throw new HttpError(422, UNREADABLE);
}

function saveMateriel(raw: string | null, data: Json, body: string): WriteOp {
  // `dehors` appartient aux séances : gardé tel quel.
  const parsed = Materiel.omit({ dehors: true }).safeParse(data);
  if (!parsed.success) {
    throw new HttpError(422, "matériel invalide", { fields: fieldsOf(parsed.error) });
  }
  if (raw !== null) readable("materiel", raw);
  const { interieur, exterieur } = parsed.data;
  const text = editNote(raw ?? "---\ninterieur: []\n---\n", body, (doc) => {
    doc.set("interieur", doc.createNode(interieur, { flow: true }));
    doc.set("exterieur", doc.createNode(exterieur, { flow: true }));
  });
  return { path: MATERIEL_PATH, text, before: raw ?? undefined };
}

/** Objectifs, et les tests qui suivaient ceux qu'on retire, dans la même écriture. */
async function saveObjectifs(
  root: string,
  raw: string | null,
  data: Json,
  body: string,
  bases: Json,
): Promise<WriteOp[]> {
  const parsed = ObjectifsFrontmatter.safeParse(data);
  if (!parsed.success) {
    throw new HttpError(422, "objectifs invalides", { fields: fieldsOf(parsed.error) });
  }
  if (raw !== null) readable("objectifs", raw);
  const next = parsed.data.objectifs;
  const before = raw === null ? [] : ObjectifsFrontmatter.parse(parseNote(raw).data).objectifs;
  const gone = new Set(before.map((o) => o.id).filter((id) => !next.some((o) => o.id === id)));

  const files = await loadStudioFiles(root);
  const { studio } = checkStudio(files);
  const ops: WriteOp[] = [];
  if (gone.size > 0) {
    const citing = (await loadParsedPropositions(root, studio)).filter(({ proposition: p }) => {
      if (p?.kind !== "programme" || p.status !== "open") return false;
      return p.repartition.some((r) => gone.has(r.objectif));
    });
    if (citing.length > 0) {
      throw new HttpError(422, "Une idée du coach encore ouverte cite cet objectif.", {
        propositions: citing.map((n) => n.slug),
      });
    }
    const tests = (studio.reperes ?? []).filter((r) => r.objectifs?.some((id) => gone.has(id)));
    const stale = tests.filter((r) => {
      const at = notePath("repere", r.slug);
      return bases[at] !== sha256(textAt(files, at)!);
    });
    if (stale.length > 0) {
      const usedBy = tests.map((r) => r.label);
      throw new HttpError(409, "Des tests suivent cet objectif.", { usedBy });
    }
    for (const r of tests) {
      const path = notePath("repere", r.slug);
      const text = textAt(files, path)!;
      const kept = r.objectifs!.filter((id) => !gone.has(id));
      const edited = editFrontmatter(text, (doc) => {
        if (kept.length === 0) doc.delete("objectifs");
        else doc.set("objectifs", doc.createNode(kept, { flow: true }));
      });
      ops.push({ path, text: edited, before: text });
    }
    refuseNewErrors(checkFuture(files, ops));
  }
  const text = editNote(raw ?? "---\nobjectifs: []\n---\n", body, (doc) => setObjectifs(doc, next));
  ops.push({ path: OBJECTIFS_PATH, text, before: raw ?? undefined });
  return ops;
}

function bodyOf(bytes: Uint8Array): Json {
  let value: unknown;
  try {
    value = JSON.parse(decode(bytes, 400));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "corps JSON invalide");
  }
  if (!isRecord(value)) throw new HttpError(400, "corps JSON : objet attendu");
  return value;
}

async function putProfil(root: string, name: ProfilName, bytes: Uint8Array) {
  // Un caractère peut coûter six octets en JSON : la note elle-même est mesurée plus bas.
  const input = bodyOf(bytes);
  const raw = await readRaw(root, name);
  if (input.version !== null && typeof input.version !== "string") {
    throw new HttpError(400, "version : version ou null attendu");
  }
  if (input.version !== (raw === null ? null : sha256(raw))) throw new HttpError(409, STALE);

  let ops: WriteOp[];
  if (name === "materiel" || name === "objectifs") {
    const data = isRecord(input.data) ? input.data : {};
    const body = textOf(input.body, "body");
    const bases = isRecord(input.bases) ? input.bases : {};
    ops =
      name === "materiel"
        ? [saveMateriel(raw, data, body)]
        : await saveObjectifs(root, raw, data, body, bases);
  } else {
    const text = editText(name, raw, editOf(input.edit));
    ops = [{ path: pathOf(name), text, before: raw ?? undefined }];
  }
  const saved = ops.at(-1)!.text!;
  if (new TextEncoder().encode(saved).length > MAX_NOTE) {
    throw new HttpError(413, "note trop longue (1 Mo maximum)");
  }
  await writeAll(root, ops);
  return json({ note: noteOf(name, saved), state: await readState(root) } satisfies ProfilSaved);
}

/** `GET profil`, `GET profil/<note>`, `PUT profil/<note>` ; `null` = pas une route du profil. */
export async function profilRoute(
  root: string,
  method: string,
  name: string | undefined,
  body: Uint8Array,
): Promise<ApiResponse | null> {
  if (name === undefined) return method === "GET" ? json(await listNotes(root)) : null;
  if (name === "fiche") {
    if (method === "GET") return json(await ficheNote(root));
    return method === "PUT" ? putFiche(root, body) : null;
  }
  if (method === "GET") return json(noteOf(nameOf(name), await readRaw(root, nameOf(name))));
  if (method === "PUT") return putProfil(root, nameOf(name), body);
  return null;
}
