import { effortText } from "./parcours.ts";
import { formatDose } from "./dose-view.ts";
import { entryState } from "./endroit-notes.ts";
import { imprevuLine } from "./imprevu.ts";
import { isLive, JournalEntry, type SeanceEntry, type SkipReason } from "./journal.ts";
import { parseNote, serializeNote } from "./note.ts";

const safe = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** `<date>-<seance|activité>-<id>.md`, segments réduits à `[a-z0-9-]` ; préfixe déjà dans l'id non répété. */
export function noteFileName(e: JournalEntry): string {
  if (e.kind === "note") return `${safe(e.date) || "sans-date"}-note.md`;
  const what =
    e.kind === "activity"
      ? safe(e.activity ?? e.label) || "activite"
      : e.kind === "releve"
        ? "releve"
        : e.kind === "endroit"
          ? "endroit"
          : safe(e.seance);
  const id = safe(e.id) || "x";
  const rest = id.startsWith(`${what}-`) ? id.slice(what.length + 1) : id;
  return `${safe(e.date) || "sans-date"}-${what}-${rest}.md`;
}

const REASONS: Record<SkipReason, string> = { pain: "douleur", time: "temps", other: "autre" };

const minutes = (sec: number) => `${Math.round(sec / 60)} min`;

const stepNote = (s: { note?: string }) => (s.note?.trim() ? ` · « ${s.note.trim()} »` : "");

function seanceBody(e: SeanceEntry): string {
  const title = `# ${e.seance} — ${e.date}`;
  const head =
    e.status === "declared"
      ? [title, "", "Déclarée faite, sans détail."]
      : [
          title,
          "",
          `Durée : ${minutes(e.durationSec)}` +
            (e.pain !== undefined ? ` · Douleur : ${e.pain}/10` : "") +
            (e.week !== undefined ? ` · semaine ${e.week}` : ""),
          ...(e.status === "stopped"
            ? [`Arrêtée : ${e.steps.length} étapes sur ${e.plannedSteps}.`]
            : []),
        ];
  const steps = e.steps.map((s) => {
    if (s.state === "skipped") {
      return `- [ ] ${s.label} — passée${s.reason ? ` (${REASONS[s.reason]})` : ""}${stepNote(s)}`;
    }
    const dose = s.done ?? s.planned;
    const text = dose ? formatDose(dose) : "";
    const pain = s.pain !== undefined ? ` · douleur ${s.pain}/10` : "";
    return `- [x] ${s.label}${text ? ` — ${text}` : ""}${pain}${stepNote(s)}`;
  });
  const note = e.note.trim() ? ["", e.note.trim()] : [];
  return [...head, ...note, "", ...steps, ""].join("\n");
}

const noteLine = (n?: string) => (n?.trim() ? `\n\n${n.trim()}` : "");

const removedTitle = (e: JournalEntry) =>
  e.kind === "note" ? "Note du jour" : "seance" in e ? e.seance : e.label;

/** Note de journal : frontmatter = l'entrée telle quelle ; corps régénéré, jamais relu. */
export function entryToNote(e: JournalEntry): string {
  const body = e.removed
    ? `# ${removedTitle(e)} — ${e.date}\n\n(effacé)\n`
    : e.kind === "note"
      ? `# Note du jour — ${e.date}\n\n${e.text}\n`
      : e.kind === "seance"
        ? seanceBody(e)
        : e.kind === "imprevu"
          ? `# ${e.seance} — ${e.date}\n\n${imprevuLine(e, (slug) => slug)}${noteLine(e.note)}\n`
          : e.kind === "releve"
            ? `# ${e.label} — ${e.date}\n\n${e.text}${noteLine(e.note)}\n`
            : e.kind === "endroit"
              ? `# ${e.label} — ${e.date}\n\n${[entryState(e), e.text?.trim()].filter(Boolean).join("\n\n")}\n`
              : `# ${e.label} — ${e.date}\n\n${["Fait", effortText(e)].filter(Boolean).join(" · ")}${e.replaces ? ` · à la place de ${e.replaces}` : ""}${noteLine(e.note)}\n`;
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

export type MergeResult = {
  added: JournalEntry[];
  updated: JournalEntry[];
  same: number;
  conflicts: string[];
};

/**
 * Fusion par `id` : l'entrée la plus récente (`updatedAt`) remplace l'ancienne ; un export
 * périmé est ignoré ; sans `updatedAt` de part ni d'autre, un contenu différent = conflit.
 * Chaque occurrence est comparée au dernier état retenu.
 */
export function mergeJournal(existing: JournalEntry[], incoming: JournalEntry[]): MergeResult {
  const known = new Map(existing.map((e) => [e.id, e]));
  const r: MergeResult = { added: [], updated: [], same: 0, conflicts: [] };
  for (const e of incoming) {
    const prev = known.get(e.id);
    if (prev === undefined) {
      r.added.push(e);
      known.set(e.id, e);
    } else if (canonical(prev) === canonical(e)) {
      r.same++;
    } else if (
      (e.updatedAt ?? "") > (prev.updatedAt ?? "") ||
      // Même âge : l'effacement l'emporte.
      (e.updatedAt === prev.updatedAt && isLive(prev) && !isLive(e))
    ) {
      const i = r.added.findIndex((a) => a.id === e.id);
      if (i >= 0) r.added[i] = e;
      else {
        const j = r.updated.findIndex((u) => u.id === e.id);
        if (j >= 0) r.updated[j] = e;
        else r.updated.push(e);
      }
      known.set(e.id, e);
    } else if (e.updatedAt !== undefined) {
      r.same++;
    } else if (!r.conflicts.includes(e.id)) {
      r.conflicts.push(e.id);
    }
  }
  return r;
}
