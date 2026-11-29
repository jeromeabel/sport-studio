import { formatDose } from "./dose-view.ts";
import { ddmm } from "./home.ts";
import {
  IMPREVU_REASON_TEXT,
  JournalEntry,
  type ImprevuEntry,
  type SeanceEntry,
  type SkipReason,
} from "./journal.ts";
import { parseNote, serializeNote } from "./note.ts";

const safe = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** `<date>-<seance|activité>-<id>.md`, segments réduits à `[a-z0-9-]` ; préfixe déjà dans l'id non répété. */
export function noteFileName(e: JournalEntry): string {
  const what = safe(e.kind === "activity" ? e.activity : e.seance);
  const id = safe(e.id) || "x";
  const rest = id.startsWith(`${what}-`) ? id.slice(what.length + 1) : id;
  return `${safe(e.date) || "sans-date"}-${what}-${rest}.md`;
}

const REASONS: Record<SkipReason, string> = { pain: "douleur", time: "temps", other: "autre" };

const minutes = (sec: number) => `${Math.round(sec / 60)} min`;

function seanceBody(e: SeanceEntry): string {
  const head = [
    `# ${e.seance} — ${e.date}`,
    "",
    `Durée : ${minutes(e.durationSec)} · Douleur de fin : ${e.pain}/10` +
      (e.week !== undefined ? ` · semaine ${e.week}` : ""),
  ];
  const steps = e.steps.map((s) => {
    if (s.state === "skipped") {
      return `- [ ] ${s.label} — passée${s.reason ? ` (${REASONS[s.reason]})` : ""}`;
    }
    const dose = s.done ?? s.planned;
    const text = dose ? formatDose(dose) : "";
    const pain = s.pain !== undefined ? ` · douleur ${s.pain}/10` : "";
    return `- [x] ${s.label}${text ? ` — ${text}` : ""}${pain}`;
  });
  const note = e.note.trim() ? ["", e.note.trim()] : [];
  return [...head, ...note, "", ...steps, ""].join("\n");
}

function imprevuIssue(e: ImprevuEntry): string {
  if (e.choice === "moved") return `décalée au ${ddmm(e.to ?? "")}`;
  if (e.choice === "replaced") return `remplacée par ${e.replacement ?? ""}`;
  return e.choice === "rest" ? "repos" : "laissée";
}

/** Note de journal : frontmatter = l'entrée telle quelle ; corps régénéré, jamais relu. */
export function entryToNote(e: JournalEntry): string {
  const body =
    e.kind === "seance"
      ? seanceBody(e)
      : e.kind === "imprevu"
        ? `# ${e.seance} — ${e.date}\n\nImprévu · ${IMPREVU_REASON_TEXT[e.reason]} · ${imprevuIssue(e)}\n`
        : `# ${e.label} — ${e.date}\n\nFait.\n`;
  return serializeNote(e, `\n${body}`);
}

/** Relit l'entrée d'une note (frontmatter validé) ; lève si invalide. */
export function noteToEntry(text: string): JournalEntry {
  return JournalEntry.parse(parseNote(text).data);
}

/** JSON à clés triées : comparaison indépendante de l'ordre des clés. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x,
  );

export type MergeResult = { added: JournalEntry[]; same: number; conflicts: string[] };

/** Fusion par `id` : jamais d'écrasement ; un même id au contenu différent = conflit. */
export function mergeJournal(existing: JournalEntry[], incoming: JournalEntry[]): MergeResult {
  const known = new Map(existing.map((e) => [e.id, canonical(e)]));
  const r: MergeResult = { added: [], same: 0, conflicts: [] };
  for (const e of incoming) {
    const prev = known.get(e.id);
    if (prev === undefined) {
      r.added.push(e);
      known.set(e.id, canonical(e));
    } else if (prev === canonical(e)) {
      r.same++;
    } else if (!r.conflicts.includes(e.id)) {
      r.conflicts.push(e.id);
    }
  }
  return r;
}
