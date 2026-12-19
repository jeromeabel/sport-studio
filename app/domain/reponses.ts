import { z } from "zod";
import { isoDate } from "./conseil.ts";
import type { NoteRow } from "./notes.ts";

const REPONSE_MAX = 400;

const id = z.string().min(1);

/** `data/reponses/<date>-<slug>.md` : `note` = texte exact auquel on répond. */
export const ReponseFrontmatter = z
  .object({ date: isoDate, entry: id, step: id.optional(), note: z.string().trim().min(1) })
  .strict();

/** Ce que le téléphone reçoit ; `text` = corps de la note, 1 à 400 caractères. */
export const BundleReponse = z
  .object({
    date: isoDate,
    entry: id,
    step: id.optional(),
    note: z.string(),
    text: z.string().min(1).max(REPONSE_MAX),
  })
  .strict();
export type BundleReponse = z.infer<typeof BundleReponse>;

export const reponseKey = (r: { entry: string; step?: string }): string =>
  r.step === undefined ? r.entry : `${r.entry}#${r.step}`;

const squash = (s: string): string => s.replace(/\s+/g, " ").trim();

/** La réponse à une note ; `stale` = la note a changé depuis (aux espaces près). */
export function reponseTo(
  row: NoteRow,
  reponses: readonly BundleReponse[],
): { reponse: BundleReponse; stale: boolean } | null {
  const key = reponseKey({ entry: row.entryId, ...(row.step !== undefined && { step: row.step }) });
  const reponse = reponses.find((r) => reponseKey(r) === key);
  return reponse ? { reponse, stale: squash(reponse.note) !== squash(row.text) } : null;
}

/** Notes auxquelles le coach a répondu, même si la note a changé depuis. */
export const answeredNotes = (
  rows: readonly NoteRow[],
  reponses: readonly BundleReponse[],
): NoteRow[] => rows.filter((r) => reponseTo(r, reponses) !== null);

/** Notes sans réponse, ou dont la réponse date d'avant leur modification. */
export function unansweredNotes(
  rows: readonly NoteRow[],
  reponses: readonly BundleReponse[],
): NoteRow[] {
  return rows.filter((r) => {
    const a = reponseTo(r, reponses);
    return a === null || a.stale;
  });
}

const SHOWN = 20;
const LINE_MAX = 120;

/** Section « Notes sans réponse » de `coach:revue` ; vide s'il n'y en a pas. */
export function unansweredLines(rows: readonly NoteRow[]): string[] {
  if (rows.length === 0) return [];
  const cut = (t: string) => {
    const one = squash(t);
    return one.length > LINE_MAX ? `${one.slice(0, LINE_MAX - 1)}…` : one;
  };
  const lines = rows
    .slice(0, SHOWN)
    .map((r) => `- ${r.entryId} · ${r.step ?? "-"} · ${r.date} · ${r.subject} · ${cut(r.text)}`);
  const more = rows.length - SHOWN;
  return [
    "",
    "## Notes sans réponse",
    ...lines,
    ...(more > 0 ? [`- et ${more} plus ${more > 1 ? "anciennes" : "ancienne"}`] : []),
    "",
  ];
}

/** Identité d'une réponse pour « lue » : refaite (date ou texte), elle redevient non lue. */
export const reponseSeenId = (r: BundleReponse): string => `${reponseKey(r)}|${r.date}|${r.text}`;

/** Réponses pas encore vues dans Notes, dont la note existe encore. */
export function unreadReponses(
  rows: readonly NoteRow[],
  reponses: readonly BundleReponse[],
  seen: ReadonlySet<string>,
): BundleReponse[] {
  const keys = new Set(
    rows.map((r) =>
      reponseKey({ entry: r.entryId, ...(r.step !== undefined && { step: r.step }) }),
    ),
  );
  return reponses.filter((r) => keys.has(reponseKey(r)) && !seen.has(reponseSeenId(r)));
}

export const unreadText = (n: number): string | null =>
  n === 0 ? null : `${n} ${n > 1 ? "réponses" : "réponse"} du coach`;
