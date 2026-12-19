import type { Bundle } from "./bundle.ts";
import type { JournalEntry } from "./journal.ts";
import { dayOf, effectiveItems, imprevuFor, programmeWeek } from "./week.ts";

type StepLike = { repere?: string | undefined };
export const hasTests = (s: { phases: { steps: StepLike[] }[] }): boolean =>
  s.phases.some((p) => p.steps.some((st) => st.repere !== undefined));

/** Tests cités par les séances de bilan du programme (tous les jours de toutes les semaines). */
export function citedTests(bundle: Bundle | null): Set<string> {
  const out = new Set<string>();
  const used = new Set(
    (bundle?.programme?.schedule ?? []).flatMap((w) =>
      Object.values(w.days).flatMap((d) =>
        (d?.items ?? []).flatMap((i) => ("seance" in i ? [i.seance] : [])),
      ),
    ),
  );
  for (const s of bundle?.seances ?? []) {
    if (!used.has(s.slug)) continue;
    for (const step of s.phases.flatMap((p) => p.steps)) if (step.repere) out.add(step.repere);
  }
  return out;
}

const doneOn = (slug: string, date: string, entries: readonly JournalEntry[]): boolean =>
  entries.some(
    (e) =>
      e.kind === "seance" &&
      e.status !== "stopped" &&
      e.date === date &&
      (e.seance === slug || e.replaces === slug),
  );

/**
 * Séances de bilan que le programme prévoit effectivement ce jour-là : décalées ici comprises,
 * décalées ailleurs, retirées ou remplacées exclues. `pending` : sans celles déjà faites.
 */
export function bilansOn(
  a: { bundle: Bundle | null; entries: readonly JournalEntry[]; date: string },
  pending = false,
): string[] {
  const { bundle, date } = a;
  const programme = bundle?.programme;
  if (!bundle || !programme) return [];
  const w = programmeWeek(programme, date);
  if (w.phase !== "during") return [];
  const entries = [...a.entries];
  return effectiveItems(w.plan.days[dayOf(date)], date, entries, bundle).flatMap((item) => {
    if (!("seance" in item)) return [];
    const seance = bundle.seances.find((s) => s.slug === item.seance);
    if (!seance || !hasTests(seance)) return [];
    if (item.movedFrom === undefined && imprevuFor(entries, date, item.seance)) return [];
    if (pending && doneOn(item.seance, date, entries)) return [];
    return [item.seance];
  });
}
