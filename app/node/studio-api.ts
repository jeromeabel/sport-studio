import { mkdir, readFile, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ZodError } from "zod";
import { applyConseils } from "../domain/apply-conseils.ts";
import { applyPoint } from "../domain/apply-point.ts";
import { ConseilFrontmatter } from "../domain/conseil.ts";
import { RepereFrontmatter } from "../domain/reperes.ts";
import { findLeaks } from "../domain/leaks.ts";
import { joinCues, NoteError, parseNote, serializeNote } from "../domain/note.ts";
import { applyCarry, planCarryLevels } from "../domain/programme-edit.ts";
import {
  crossCheckProgrammes,
  pendingSeances,
  proposedProgramme,
} from "../domain/programme-proposition.ts";
import {
  DECISIONS,
  conseilProgress,
  decideConseilItem,
  decideItem,
  pointProgress,
  type ConseilProposition,
  type Decision,
  type PointProposition,
  ProgrammeProposition,
  SeanceProposition,
  type PropositionNote,
} from "../domain/proposition.ts";
import {
  Dose,
  ExerciseFrontmatter,
  ProgrammeFrontmatter,
  SeanceFrontmatter,
  type Programme,
} from "../domain/schema.ts";
import { nextImageName } from "../domain/studio-edit.ts";
import {
  checkStudio,
  repereUsedBy,
  testsUsing,
  usedBy,
  type StudioFiles,
} from "../domain/studio.ts";
import { compileToDisk, localDate } from "./compile-disk.ts";
import { loadStudioFiles } from "./load.ts";
import { loadObjectifs, loadParsedPropositions, loadPropositions } from "./propositions.ts";
import { PublishError, publishExercise } from "./publish.ts";
import {
  checkFuture,
  notePath,
  readState,
  sha256,
  type FileOp,
  type Kind,
} from "./studio-state.ts";
import { writeFileAtomic } from "./write.ts";

export type ApiRequest = {
  method: string;
  url: string;
  headers: Record<string, string | undefined>;
  remoteAddress: string | undefined;
  body: Uint8Array;
};
export type ApiResponse = {
  status: number;
  type: "json" | "png" | "zip";
  body: unknown | Uint8Array;
};

/** Taille maximale d'un corps de requête (PNG compris). */
export const MAX_BODY = 10 * 1024 * 1024;

const PREFIX = "/api/studio";
const SLUG = /^[a-z0-9-]+$/;
const IMAGE = /^[a-z0-9-]+\.png$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const LOOPBACK = /^(127(\.\d{1,3}){3}|::1|::ffff:127(\.\d{1,3}){3})$/;
/** Les réponses du coach s'écrivent avec le coach : pas d'éditeur au studio. */
type EditKind = Exclude<Kind, "reponse">;
const KINDS: readonly EditKind[] = ["exercise", "seance", "programme", "conseil", "repere"];
const SCHEMAS = {
  exercise: ExerciseFrontmatter,
  seance: SeanceFrontmatter,
  programme: ProgrammeFrontmatter,
  conseil: ConseilFrontmatter,
  repere: RepereFrontmatter,
} as const;
const CATALOGUES = ["catalogue", "data/catalogue"] as const;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const json = (body: unknown, status = 200): ApiResponse => ({ status, type: "json", body });
const fail = (status: number, error: string, extra: Record<string, unknown> = {}) =>
  json({ error, ...extra }, status);

/** En-têtes de toute réponse de l'API (CORP : aucune intégration cross-origin). */
export function responseHeaders(type: string): Record<string, string> {
  return {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
}

/** Garde : loopback, `Host`, `Origin` et `Sec-Fetch-Site` du serveur, type de contenu des écritures. */
function guard(port: number, req: ApiRequest, upload: boolean): string | null {
  if (!req.remoteAddress || !LOOPBACK.test(req.remoteAddress)) return "adresse non locale";
  const host = req.headers.host;
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return "en-tête Host refusé";
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== `http://${host}`) return "en-tête Origin refusé";
  // Une <img> cross-site n'envoie pas d'Origin : Sec-Fetch-Site la trahit.
  const site = req.headers["sec-fetch-site"];
  if (site !== undefined && site !== "same-origin" && site !== "none")
    return "en-tête Sec-Fetch-Site refusé";
  if (req.method !== "GET") {
    const type = (req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
    if (type !== (upload ? "image/png" : "application/json")) return "type de contenu refusé";
  }
  return null;
}

// --- Lecture des entrées -------------------------------------------------------------------

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function parseBody(body: Uint8Array): Json {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new HttpError(400, "corps JSON invalide");
  }
  if (!isRecord(value)) throw new HttpError(400, "corps JSON : objet attendu");
  return value;
}

function slugOf(v: unknown): string {
  if (typeof v !== "string" || !SLUG.test(v))
    throw new HttpError(400, "slug invalide (a-z, 0-9, -)");
  return v;
}

function kindOf(v: unknown): EditKind {
  if (!KINDS.includes(v as EditKind))
    throw new HttpError(400, "kind : exercise, seance, programme, conseil ou repere");
  return v as EditKind;
}

function optString(v: unknown, field: string): string {
  if (v === undefined) return "";
  if (typeof v !== "string") throw new HttpError(400, `${field} : texte attendu`);
  return v;
}

function cuesOf(v: unknown): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((c) => typeof c === "string" && !c.includes("\n"))) {
    throw new HttpError(400, "cues : liste de textes d'une ligne attendue");
  }
  return v;
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

function decodeBase64(v: string, name: string): Uint8Array {
  if (v.length % 4 !== 0 || !BASE64.test(v)) throw new HttpError(400, `${name} : base64 invalide`);
  return new Uint8Array(Buffer.from(v, "base64"));
}

const isPng = (data: Uint8Array) =>
  data.length >= 8 && PNG_SIGNATURE.every((b, i) => data[i] === b);

function pngOf(data: Uint8Array): Uint8Array {
  if (!isPng(data)) throw new HttpError(400, "image refusée : ce n'est pas un PNG");
  return data;
}

// --- Règle d'écriture ----------------------------------------------------------------------

const textAt = (files: StudioFiles, path: string) => files.notes.find((n) => n.path === path)?.text;

const notePaths = (kind: Kind, slug: string) =>
  kind === "exercise"
    ? [notePath(kind, slug, false), notePath(kind, slug, true)]
    : [notePath(kind, slug)];

/** Version : création (`null`) → aucune note de ce slug ; sinon `sha256` identique au disque. */
function checkBase(files: StudioFiles, kind: Kind, slug: string, path: string, base: unknown) {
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

function fieldsOf(e: ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of e.issues) {
    const key = issue.path.length === 0 ? "(racine)" : issue.path.join(".");
    fields[key] ??= issue.message;
  }
  return fields;
}

/** Chemin et texte de la note ; schéma, puis fuite (catalogue public) → 422. */
function buildNote(kind: EditKind, slug: string, input: Json): { path: string; text: string } {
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

function refuseNewErrors(errors: string[]) {
  if (errors.length > 0) throw new HttpError(422, errors.join("\n"), { errors });
}

const writeText = async (root: string, path: string, text: string) => {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFileAtomic(join(root, path), new TextEncoder().encode(text));
};

/** `before` = texte d'origine de la note (absent = note nouvelle). */
type WriteOp = FileOp & { before?: string };

/**
 * Écrit les notes dans l'ordre ; en cas d'échec, restaure les notes déjà écrites (ou supprime les
 * nouvelles). L'écriture qui échoue est atomique : l'original est intact, on ne le supprime jamais.
 */
async function writeAll(root: string, ops: WriteOp[]) {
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

/** Images (chemins relatifs à la racine) citées par les postures d'une note ; illisible → aucune. */
function posturesOf(path: string, text: string): string[] {
  try {
    const postures = parseNote(text).data.postures;
    if (!Array.isArray(postures)) return [];
    return postures.flatMap((p: unknown) =>
      isRecord(p) && typeof p.image === "string" ? [`${dirname(path)}/${p.image}`] : [],
    );
  } catch {
    return [];
  }
}

/** Images citées par une note, à l'exception de `except`. */
function referencedImages(files: StudioFiles, except?: string): Set<string> {
  return new Set(
    files.notes.filter((n) => n.path !== except).flatMap((n) => posturesOf(n.path, n.text)),
  );
}

// --- Routes --------------------------------------------------------------------------------

async function putNote(root: string, input: Json) {
  const kind = kindOf(input.kind);
  const slug = slugOf(input.slug);
  const files = await loadStudioFiles(root);
  const data = isRecord(input.data) ? input.data : {};
  checkBase(files, kind, slug, notePath(kind, slug, data.private === true), input.base);
  const { path, text } = buildNote(kind, slug, input);
  // Postures retirées : leur PNG n'est plus cité par rien d'autre → supprimé avec l'enregistrement.
  const orphans: string[] = [];
  if (kind === "exercise") {
    const before = textAt(files, path);
    const kept = new Set(posturesOf(path, text));
    const others = referencedImages(files, path);
    for (const image of before === undefined ? [] : posturesOf(path, before)) {
      if (!kept.has(image) && !others.has(image) && files.images.has(image)) orphans.push(image);
    }
  }
  const unique = [...new Set(orphans)];
  refuseNewErrors(checkFuture(files, [{ path, text }], { remove: unique }));
  await writeText(root, path, text);
  for (const image of unique) {
    // Enregistrement fait : un PNG qui résiste ne bloque pas, mais reste signalé (le garde anti-fuite le verra).
    await rm(join(root, image), { force: true }).catch((e: unknown) =>
      console.warn(`${image} : PNG orphelin non supprimé, à retirer à la main (${String(e)})`),
    );
  }
  return json(await readState(root));
}

async function createExercise(root: string, input: Json) {
  const slug = slugOf(input.slug);
  const files = await loadStudioFiles(root);
  const data = isRecord(input.data) ? input.data : {};
  checkBase(files, "exercise", slug, notePath("exercise", slug, data.private === true), null);
  if (!Array.isArray(input.images)) throw new HttpError(400, "images : liste attendue");
  const dir = data.private === true ? "data/catalogue" : "catalogue";
  const images = input.images.map((img: unknown) => {
    if (!isRecord(img) || typeof img.name !== "string" || !IMAGE.test(img.name)) {
      throw new HttpError(400, "nom d'image invalide (a-z, 0-9, -, .png)");
    }
    if (typeof img.base64 !== "string") throw new HttpError(400, `${img.name} : base64 attendu`);
    return {
      path: `${dir}/${img.name}`,
      data: pngOf(decodeBase64(img.base64, img.name)),
    };
  });
  const paths = images.map((i) => i.path);
  if (new Set(paths).size !== paths.length) throw new HttpError(400, "image en double");
  // Un PNG déjà sur disque mais cité par aucune note est un reste : il est écrasé.
  const cited = referencedImages(files);
  const existing = paths.find((p) => files.images.has(p) && cited.has(p));
  if (existing) throw new HttpError(409, `${existing} : existe déjà`);

  const { path, text } = buildNote("exercise", slug, input);
  refuseNewErrors(checkFuture(files, [{ path, text }], { add: paths }));

  await mkdir(join(root, dir), { recursive: true });
  const written: string[] = [];
  try {
    for (const img of images) {
      await writeFileAtomic(join(root, img.path), img.data);
      written.push(img.path);
    }
    await writeText(root, path, text);
  } catch (e) {
    for (const p of written) await rm(join(root, p), { force: true });
    throw e;
  }
  return json(await readState(root));
}

async function uploadImage(root: string, slug: string, body: Uint8Array) {
  const files = await loadStudioFiles(root);
  const note = notePaths("exercise", slug).find((p) => textAt(files, p) !== undefined);
  if (!note) throw new HttpError(404, `exercice « ${slug} » introuvable`);
  const data = pngOf(body);
  const dir = dirname(note);
  const taken = [...files.images].map((p) => p.slice(p.lastIndexOf("/") + 1));
  const name = nextImageName(slug, taken);
  await writeFileAtomic(join(root, dir, name), data);
  return json({ name });
}

async function deleteNote(root: string, input: Json) {
  const kind = kindOf(input.kind);
  const slug = slugOf(input.slug);
  if (typeof input.base !== "string") throw new HttpError(400, "base : version attendue");
  const files = await loadStudioFiles(root);
  const candidates = notePaths(kind, slug).filter((p) => textAt(files, p) !== undefined);
  if (candidates.length === 0)
    throw new HttpError(404, `${notePaths(kind, slug)[0]} : note introuvable`);
  const path = candidates.find((p) => sha256(textAt(files, p)!) === input.base);
  if (!path) throw new HttpError(409, "note modifiée ailleurs, recharger");

  let images: string[] = [];
  if (kind === "exercise") {
    const { studio } = checkStudio(files);
    const users = usedBy(studio, slug);
    if (users.length > 0) {
      throw new HttpError(422, `exercice utilisé par : ${users.join(", ")}`, { usedBy: users });
    }
    const tests = testsUsing(studio, slug);
    if (tests.length > 0) {
      throw new HttpError(422, `image utilisée par les tests : ${tests.join(", ")}`);
    }
    const dir = dirname(path);
    const exercise = studio.exercises.find((e) => notePath("exercise", e.slug, e.private) === path);
    images = [...new Set(exercise?.postures.map((p) => `${dir}/${p.image}`) ?? [])].filter((p) =>
      files.images.has(p),
    );
  }
  if (kind === "repere") {
    const users = repereUsedBy(checkStudio(files).studio, slug);
    if (users.length > 0) {
      throw new HttpError(422, `test cité par : ${users.join(", ")}`, { usedBy: users });
    }
  }
  refuseNewErrors(checkFuture(files, [{ path, text: null }], { remove: images }));
  await rm(join(root, path));
  for (const p of images) await rm(join(root, p), { force: true });
  return json(await readState(root));
}

/** La publication ne doit introduire aucune erreur (séance, programme…) : sinon 422, rien déplacé. */
async function checkPublishFuture(root: string, slug: string) {
  const files = await loadStudioFiles(root);
  const source = notePath("exercise", slug, true);
  const before = textAt(files, source);
  if (before === undefined || textAt(files, notePath("exercise", slug, false)) !== undefined)
    return;
  const note = parseNote(before);
  const target = notePath("exercise", slug, false);
  const images = posturesOf(source, before).filter((i) => files.images.has(i));
  const text = serializeNote({ ...note.data, private: false }, note.body);
  const moved = images.map((i) => `catalogue/${i.slice(i.lastIndexOf("/") + 1)}`);
  refuseNewErrors(
    checkFuture(
      files,
      [
        { path: source, text: null },
        { path: target, text },
      ],
      { add: moved, remove: images },
    ),
  );
}

async function publish(root: string, slug: string) {
  await checkPublishFuture(root, slug);
  try {
    await publishExercise(root, slug);
  } catch (e) {
    if (e instanceof PublishError) throw new HttpError(e.status, e.message);
    throw e; // erreur disque : 500 (NoteError : 422) par handleStudio
  }
  return json(await readState(root));
}

async function compile(root: string, now: Date) {
  const result = await compileToDisk(root, now);
  if (!result.ok) {
    throw new HttpError(422, `compilation refusée : ${result.errors.length} erreur(s)`, {
      errors: result.errors,
    });
  }
  return json({ path: result.path, bytes: result.bytes });
}

async function carryPlan(root: string, slug: string, now: Date) {
  const files = await loadStudioFiles(root);
  const { studio } = checkStudio(files);
  const p = studio.programmes.find((x) => x.slug === slug);
  if (!p) throw new HttpError(404, `programme « ${slug} » introuvable`);
  return {
    files,
    studio,
    plan: planCarryLevels(p, studio.seances, studio.programmes, localDate(now)),
  };
}

async function carryLevels(root: string, slug: string, input: Json, now: Date) {
  const bases = input.bases;
  if (!isRecord(bases) || !Object.values(bases).every((b) => typeof b === "string")) {
    throw new HttpError(400, "bases : { chemin: version } attendu");
  }
  const { files, studio, plan } = await carryPlan(root, slug, now);
  if (!plan.allowed) throw new HttpError(422, plan.reason);

  const updated = applyCarry(studio.seances, plan.updates);
  const paths = [
    ...new Set([...updated.map((s) => notePath("seance", s.slug)), ...Object.keys(bases)]),
  ];
  for (const path of paths) {
    const current = textAt(files, path);
    if (current === undefined || bases[path] !== sha256(current)) {
      throw new HttpError(409, `${path} : note modifiée ailleurs, recharger`);
    }
  }
  const ops: WriteOp[] = updated.map(({ slug: s, notes, ...fm }) => ({
    path: notePath("seance", s),
    text: serializeNote(fm, notes),
    before: textAt(files, notePath("seance", s)),
  }));
  refuseNewErrors(checkFuture(files, ops));

  await writeAll(root, ops);
  return json(await readState(root));
}

// --- Propositions --------------------------------------------------------------------------

const unprocessable = (reason: string) => new HttpError(422, reason);

/** Note de proposition (404 si absente), version `base` vérifiée (409). */
async function propositionOf(root: string, slug: string, base: unknown, today?: string) {
  if (typeof base !== "string") throw new HttpError(400, "base : version attendue");
  const files = await loadStudioFiles(root);
  const { studio } = checkStudio(files);
  const notes = await loadPropositions(root, studio, today);
  const note = notes.find((n) => n.slug === slug);
  if (!note) throw new HttpError(404, `data/propositions/${slug}.md : note introuvable`);
  if (sha256(note.text) !== base) throw new HttpError(409, "note modifiée ailleurs, recharger");
  return { files, studio, note, notes };
}

const withDone = (note: PropositionNote, proposition: object) =>
  serializeNote(proposition, note.body);

/** Proposition décidable ligne par ligne : `point` ou `conseil` (une séance ne se décide pas). */
function itemsOf(note: PropositionNote): PointProposition | ConseilProposition {
  if (!note.proposition) throw unprocessable(note.errors.join("\n"));
  if (note.proposition.kind === "seance") {
    throw unprocessable("proposition de séance : pas de point");
  }
  if (note.proposition.kind === "programme") {
    throw unprocessable("proposition de programme : pas de point");
  }
  return note.proposition;
}

function doseFinal(v: unknown): Dose | undefined {
  if (v === undefined) return undefined;
  const parsed = Dose.safeParse(v);
  if (!parsed.success) throw new HttpError(400, "final : dose invalide");
  return parsed.data;
}

function textFinal(v: unknown): string | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== "string") throw new HttpError(400, "final : texte attendu");
  return v;
}

async function decide(root: string, slug: string, input: Json) {
  const item = input.item;
  if (typeof item !== "string") throw new HttpError(400, "item : identifiant attendu");
  if (!DECISIONS.includes(input.decision as Decision)) {
    throw new HttpError(400, `decision : ${DECISIONS.join(", ")}`);
  }
  const decision = input.decision as Decision;
  const { note } = await propositionOf(root, slug, input.base);
  const p = itemsOf(note);
  const result =
    p.kind === "point"
      ? decideItem(p, item, decision, doseFinal(input.final))
      : decideConseilItem(p, item, decision, textFinal(input.final));
  if (!result.ok) throw unprocessable(result.error);
  await writeText(root, note.path, withDone(note, result.value));
  return json(await readState(root));
}

type Loaded = Awaited<ReturnType<typeof propositionOf>>;

async function applyProposition(root: string, slug: string, input: Json, today: string) {
  const loaded = await propositionOf(root, slug, input.base);
  const p = itemsOf(loaded.note);
  // Les erreurs d'item ne bloquent pas : l'application marque ces items `blocked`.
  if (loaded.note.blocking.length > 0) throw unprocessable(loaded.note.blocking.join("\n"));
  return p.kind === "point"
    ? applyPointProposition(root, loaded, p, input, today)
    : applyConseilProposition(root, loaded, p, input, today);
}

const outcomesOf = (items: { id: string; outcome?: string; outcomeNote?: string }[]) =>
  items.flatMap((it) =>
    it.outcome ? [{ id: it.id, outcome: it.outcome, outcomeNote: it.outcomeNote }] : [],
  );

async function applyPointProposition(
  root: string,
  { files, studio, note }: Loaded,
  point: PointProposition,
  input: Json,
  today: string,
) {
  if (typeof input.programmeBase !== "string") {
    throw new HttpError(400, "programmeBase : version attendue");
  }
  const programme = studio.programmes.find((p) => p.slug === point.programme);
  if (!programme) throw unprocessable(`programme « ${point.programme} » introuvable`);
  const programmePath = notePath("programme", programme.slug);
  const current = textAt(files, programmePath);
  if (current === undefined || sha256(current) !== input.programmeBase) {
    throw new HttpError(409, `${programmePath} : note modifiée ailleurs, recharger`);
  }
  const result = applyPoint(programme, studio.seances, point, today);
  if (!result.ok) throw unprocessable(result.reason);

  const ops: WriteOp[] = [];
  if (result.changed) {
    const fm: Partial<Programme> = { ...result.programme };
    delete fm.slug;
    delete fm.notes;
    ops.push({ path: programmePath, text: serializeNote(fm, programme.notes), before: current });
  }
  ops.push({ path: note.path, text: withDone(note, result.proposition), before: note.text });
  refuseNewErrors(
    checkFuture(
      files,
      ops.filter((o) => o.path === programmePath),
    ),
  );
  await writeAll(root, ops);
  return json({
    state: await readState(root),
    outcomes: outcomesOf(result.proposition.items),
    week: result.week,
    monday: result.monday,
  });
}

/** `bases` : version de chaque note visée par un `deactivate` accepté et encore présente (409 sinon). */
async function applyConseilProposition(
  root: string,
  { files, studio, note }: Loaded,
  p: ConseilProposition,
  input: Json,
  today: string,
) {
  const bases = input.bases ?? {};
  if (!isRecord(bases) || !Object.values(bases).every((b) => typeof b === "string")) {
    throw new HttpError(400, "bases : { chemin: version } attendu");
  }
  if (p.status === "done") throw unprocessable("proposition déjà traitée");
  if (!conseilProgress(p).canApply) {
    throw unprocessable("décider chaque ligne, au moins une acceptée");
  }
  const diskSlugs = files.notes
    .map((n) => /^data\/conseils\/([^/]+)\.md$/.exec(n.path)?.[1])
    .filter((s): s is string => s !== undefined);
  const result = applyConseils(p, studio, today, diskSlugs);
  // Base exigée seulement pour les désactivations réellement appliquées (les items bloqués n'écrivent rien).
  for (const it of result.proposition.items) {
    if (it.action !== "deactivate" || it.outcome !== "applied") continue;
    const path = notePath("conseil", it.target!);
    const current = textAt(files, path);
    if (current === undefined || bases[path] !== sha256(current)) {
      throw new HttpError(409, `${path} : note modifiée ailleurs, recharger`);
    }
  }
  const targets = new Set(studio.conseils.map((c) => c.slug));
  const ops: WriteOp[] = result.writes.map((w) => {
    const path = notePath("conseil", w.slug);
    const before = textAt(files, path);
    // Une note illisible n'est pas dans `studio.conseils` : on ne l'écrase pas.
    if (before !== undefined && !targets.has(w.slug)) {
      throw new HttpError(409, `${path} : existe déjà`);
    }
    return { path, text: serializeNote(w.frontmatter, w.notes), before };
  });
  refuseNewErrors(checkFuture(files, ops));
  ops.push({ path: note.path, text: withDone(note, result.proposition), before: note.text });
  await writeAll(root, ops);
  return json({ state: await readState(root), outcomes: outcomesOf(result.proposition.items) });
}

async function closeProposition(root: string, slug: string, input: Json) {
  const { note } = await propositionOf(root, slug, input.base);
  const p = note.proposition;
  if (!p) throw unprocessable(note.errors.join("\n"));
  if (p.status === "done") throw unprocessable("proposition déjà traitée");
  const canClose =
    p.kind === "point"
      ? pointProgress(p).canClose
      : p.kind === "conseil"
        ? conseilProgress(p).canClose
        : true;
  if (!canClose) throw unprocessable("décider chaque ligne avant de clore");
  await writeText(root, note.path, withDone(note, { ...p, status: "done" }));
  return json(await readState(root));
}

const withVariantOf = <T extends object>(seance: T, variantOf: string | undefined) =>
  variantOf === undefined ? seance : { ...seance, variantOf };

/** `variantOf` de l'entrée : absent → `undefined`, sinon texte (le schéma contrôle le slug). */
function variantOfInput(v: unknown): string | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== "string") throw new HttpError(400, "variantOf : texte attendu");
  return v;
}

/** Brouillon modifié : séance validée par `SeanceFrontmatter` (422 avec erreurs de champ). */
function editedSeance(input: Json) {
  const parsed = SeanceFrontmatter.safeParse(input.seance);
  if (!parsed.success) {
    throw new HttpError(422, "séance invalide", {
      fields: fieldsOf(parsed.error),
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`),
    });
  }
  return parsed.data;
}

async function saveSeanceDraft(root: string, slug: string, input: Json) {
  const { note } = await propositionOf(root, slug, input.base);
  const p = note.proposition;
  if (!p) throw unprocessable(note.errors.join("\n"));
  if (p.kind !== "seance") throw unprocessable(`proposition de ${p.kind} : pas de séance`);
  if (p.status === "done") throw unprocessable("proposition déjà traitée");
  const seance = editedSeance(input);
  const rest: Omit<typeof p, "variantOf"> = { ...p };
  delete (rest as { variantOf?: string }).variantOf;
  const ids = new Set(seance.phases.flatMap((ph) => ph.steps.map((s) => s.id)));
  const next = {
    ...rest,
    seance,
    sources: p.sources.filter((s) => s.step === undefined || ids.has(s.step)),
  };
  const draft = withVariantOf(next, variantOfInput(input.variantOf));
  const checked = SeanceProposition.safeParse(draft);
  if (!checked.success) {
    throw new HttpError(422, "brouillon invalide", {
      fields: fieldsOf(checked.error),
      errors: checked.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`),
    });
  }
  await writeText(root, note.path, withDone(note, draft));
  return json(await readState(root));
}

async function seanceFromProposition(root: string, slug: string, input: Json) {
  const name = slugOf(input.slug);
  const { files, note } = await propositionOf(root, slug, input.base);
  const p = note.proposition;
  if (!p) throw unprocessable(note.errors.join("\n"));
  if (p.kind !== "seance") throw unprocessable(`proposition de ${p.kind} : pas de séance`);
  if (p.status === "done") throw unprocessable("proposition déjà traitée");
  if (note.errors.length > 0) throw unprocessable(note.errors.join("\n"));
  const path = notePath("seance", name);
  if (textAt(files, path) !== undefined) throw new HttpError(409, `${path} : existe déjà`);
  const edited = input.seance !== undefined;
  const seance = edited ? editedSeance(input) : p.seance;
  const variantOf = edited ? variantOfInput(input.variantOf) : p.variantOf;
  const ops: WriteOp[] = [{ path, text: serializeNote(withVariantOf(seance, variantOf), "") }];
  refuseNewErrors(checkFuture(files, ops));
  ops.push({ path: note.path, text: withDone(note, { ...p, status: "done" }), before: note.text });
  await writeAll(root, ops);
  return json({ state: await readState(root), slug: name });
}

/** Brouillon modifié d'une proposition de programme, validé par `ProgrammeProposition`. */
function editedProgrammeDraft(p: ProgrammeProposition, input: Json): ProgrammeProposition {
  const { complet, blocks, tests } = input;
  if (complet !== undefined && p.suite !== undefined) {
    throw unprocessable("proposition de suite : pas de programme complet");
  }
  if (blocks !== undefined && p.complet !== undefined) {
    throw unprocessable("proposition de programme complet : pas de blocs");
  }
  if (blocks !== undefined && !Array.isArray(blocks)) {
    throw new HttpError(400, "blocks : liste attendue");
  }
  const draft = {
    ...p,
    ...(complet === undefined ? {} : { complet }),
    ...(blocks === undefined
      ? {}
      : { suite: { blocks, ...(tests === undefined ? {} : { tests }) } }),
  };
  const checked = ProgrammeProposition.safeParse(draft);
  if (!checked.success) {
    throw new HttpError(422, "brouillon invalide", {
      fields: fieldsOf(checked.error),
      errors: checked.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`),
    });
  }
  return checked.data;
}

function openProgramme(note: PropositionNote): ProgrammeProposition {
  const p = note.proposition;
  if (!p) throw unprocessable(note.errors.join("\n"));
  if (p.kind !== "programme") throw unprocessable(`proposition de ${p.kind} : pas de programme`);
  if (p.status === "done") throw unprocessable("proposition déjà traitée");
  return p;
}

async function saveProgrammeDraft(root: string, slug: string, input: Json, today: string) {
  const { note } = await propositionOf(root, slug, input.base, today);
  const draft = editedProgrammeDraft(openProgramme(note), input);
  await writeText(root, note.path, withDone(note, draft));
  return json(await readState(root));
}

async function programmeFromProposition(root: string, slug: string, input: Json, today: string) {
  const { files, studio, note, notes } = await propositionOf(root, slug, input.base, today);
  const p = editedProgrammeDraft(openProgramme(note), input);
  const path = notePath("programme", p.programme);
  const before = textAt(files, path);
  // Dits avant les erreurs croisées : leur message est celui que le studio affiche.
  if (p.complet) {
    if (before !== undefined) throw new HttpError(409, `${path} : existe déjà`);
    if (p.complet.start < today) throw unprocessable("début passé : choisir un lundi à venir");
  } else {
    if (typeof input.programmeBase !== "string") {
      throw new HttpError(400, "programmeBase : version attendue");
    }
    if (before === undefined) throw unprocessable(`programme « ${p.programme} » introuvable`);
    if (sha256(before) !== input.programmeBase) {
      throw new HttpError(409, `${path} : note modifiée ailleurs, recharger`);
    }
  }
  // Contrôles croisés refaits sur le brouillon (pas sur la note enregistrée).
  const parsed = await loadParsedPropositions(root, studio);
  const { state: objectifs } = await loadObjectifs(root);
  const draftNotes = parsed.map((n) =>
    n.slug === note.slug ? { ...n, proposition: { ...p, status: "open" as const } } : n,
  );
  const checked = crossCheckProgrammes(draftNotes, studio, objectifs, today).find(
    (n) => n.slug === note.slug,
  );
  if (checked && checked.blocking.length > 0) throw unprocessable(checked.blocking.join("\n"));
  const pending = pendingSeances(p, notes, studio);
  if (pending.length > 0) {
    const ids = pending.map((x) => x.proposition).join(", ");
    throw unprocessable(`séances à relire d'abord : ${ids}`);
  }
  let text: string;
  if (p.complet) {
    text = serializeNote(p.complet, "");
  } else {
    const result = proposedProgramme(p, studio, today);
    if (!result.ok) throw unprocessable(result.reason);
    const body = studio.programmes.find((g) => g.slug === p.programme)?.notes ?? "";
    // Le programme lu porte aussi son slug et son corps : ils ne vont pas dans l'en-tête.
    const fm: Partial<Programme> = { ...result.programme };
    delete fm.slug;
    delete fm.notes;
    text = serializeNote(fm, body);
  }
  const ops: WriteOp[] = [{ path, text, before }];
  refuseNewErrors(checkFuture(files, ops));
  ops.push({ path: note.path, text: withDone(note, { ...p, status: "done" }), before: note.text });
  await writeAll(root, ops);
  return json({ state: await readState(root), slug: p.programme });
}

async function serveBundle(root: string) {
  const data = await readFile(join(root, "data/build/bundle.zip")).catch(() => null);
  if (!data) throw new HttpError(404, "aucun bundle : Préparer pour le téléphone");
  return { status: 200, type: "zip" as const, body: new Uint8Array(data) };
}

async function serveImage(root: string, scope: string | undefined, name: string | undefined) {
  if ((scope !== "public" && scope !== "private") || !name || !IMAGE.test(name)) {
    throw new HttpError(400, "image : /image/{public|private}/<nom>.png");
  }
  const path = join(root, scope === "public" ? CATALOGUES[0] : CATALOGUES[1], name);
  const data = await readFile(path).catch(() => null);
  if (!data) throw new HttpError(404, `${name} : image introuvable`);
  return { status: 200, type: "png" as const, body: new Uint8Array(data) };
}

async function route(root: string, req: ApiRequest, parts: string[], now: () => Date) {
  const [head, a, b, ...rest] = parts;
  const m = req.method;
  if (rest.length > 0) throw new HttpError(404, "route inconnue");
  if (m === "GET" && head === "state" && a === undefined) return json(await readState(root));
  if (m === "GET" && head === "bundle" && a === undefined) return serveBundle(root);
  if (m === "GET" && head === "image") return serveImage(root, a, b);
  if (b === undefined && a === undefined) {
    if (m === "PUT" && head === "note") return putNote(root, parseBody(req.body));
    if (m === "DELETE" && head === "note") return deleteNote(root, parseBody(req.body));
    if (m === "POST" && head === "exercise") return createExercise(root, parseBody(req.body));
    if (m === "POST" && head === "compile") return compile(root, now());
  }
  if (head === "proposition" && a !== undefined && b !== undefined) {
    const slug = slugOf(a);
    if (m === "PUT" && b === "decision") return decide(root, slug, parseBody(req.body));
    if (m === "POST" && b === "apply") {
      return applyProposition(root, slug, parseBody(req.body), localDate(now()));
    }
    if (m === "POST" && b === "close") return closeProposition(root, slug, parseBody(req.body));
    if (m === "PUT" && b === "seance") return saveSeanceDraft(root, slug, parseBody(req.body));
    if (m === "POST" && b === "seance") {
      return seanceFromProposition(root, slug, parseBody(req.body));
    }
    if (m === "PUT" && b === "programme") {
      return saveProgrammeDraft(root, slug, parseBody(req.body), localDate(now()));
    }
    if (m === "POST" && b === "programme") {
      return programmeFromProposition(root, slug, parseBody(req.body), localDate(now()));
    }
  }
  if (b === undefined && a !== undefined) {
    if (m === "POST" && head === "image") return uploadImage(root, slugOf(a), req.body);
    if (m === "POST" && head === "publish") return publish(root, slugOf(a));
    if (head === "carry-levels" && m === "GET") {
      return json((await carryPlan(root, slugOf(a), now())).plan);
    }
    if (head === "carry-levels" && m === "POST") {
      return carryLevels(root, slugOf(a), parseBody(req.body), now());
    }
  }
  throw new HttpError(404, "route inconnue");
}

/** Point d'entrée de `/api/studio` : garde, taille, puis la route. */
export async function handleStudio(
  root: string,
  port: number,
  req: ApiRequest,
  now: () => Date,
): Promise<ApiResponse> {
  const pathname = new URL(req.url, "http://studio.invalid").pathname;
  if (pathname !== PREFIX && !pathname.startsWith(`${PREFIX}/`)) return fail(404, "route inconnue");
  const parts = pathname.slice(PREFIX.length + 1).split("/");
  const refused = guard(port, req, req.method === "POST" && parts[0] === "image");
  if (refused) return fail(403, refused);
  if (req.body.length > MAX_BODY) return fail(413, "corps trop volumineux (10 Mo maximum)");
  try {
    return await route(root, req, parts, now);
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.message, e.extra);
    if (e instanceof NoteError) return fail(422, e.message);
    return fail(500, e instanceof Error ? e.message : String(e));
  }
}
