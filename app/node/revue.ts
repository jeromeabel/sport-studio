import { join } from "node:path";
import { strFromU8 } from "fflate";
import { BUNDLE_FILES, BundleSchema, buildBundle, type Bundle } from "../domain/bundle.ts";
import { allNotes } from "../domain/notes.ts";
import { unansweredLines, unansweredNotes } from "../domain/reponses.ts";
import { departLines, repereLines } from "../domain/repere-facts.ts";
import { buildReview, reviewPeriod, reviewText, type PeriodKind } from "../domain/revue.ts";
import { checkStudio } from "../domain/studio.ts";
import { localDate } from "./compile-disk.ts";
import { JOURNAL_DIR, loadEntries } from "./journal-import.ts";
import { loadStudioFiles } from "./load.ts";
import { loadObjectifs } from "./propositions.ts";

export type RevueResult = { ok: true; text: string } | { ok: false; errors: string[] };

/** Bundle tel que le téléphone le lirait aujourd'hui (programme actif résolu). */
function bundleOf(files: Record<string, Uint8Array>): Bundle {
  const json = (name: string): unknown => JSON.parse(strFromU8(files[name]!));
  return BundleSchema.parse({
    manifest: json(BUNDLE_FILES.manifest),
    exos: json(BUNDLE_FILES.exos),
    seances: json(BUNDLE_FILES.seances),
    programme: json(BUNDLE_FILES.programme),
    conseils: json(BUNDLE_FILES.conseils),
    ...(files[BUNDLE_FILES.reperes] && { reperes: json(BUNDLE_FILES.reperes) }),
    ...(files[BUNDLE_FILES.reponses] && { reponses: json(BUNDLE_FILES.reponses) }),
  });
}

/**
 * Texte de `pnpm coach:revue` : faits de la semaine ou du mois de `date`, lus du journal.
 * Ne lève pas : une note illisible (journal, bundle) devient une erreur claire.
 */
export async function revueLines(
  root: string,
  kind: PeriodKind,
  date: string,
  now: Date,
): Promise<RevueResult> {
  try {
    return await revue(root, kind, date, now);
  } catch (e) {
    return { ok: false, errors: [e instanceof Error ? e.message : String(e)] };
  }
}

async function revue(
  root: string,
  kind: PeriodKind,
  date: string,
  now: Date,
): Promise<RevueResult> {
  const today = localDate(now);
  const { studio, errors } = checkStudio(await loadStudioFiles(root));
  if (errors.length > 0) return { ok: false, errors };
  const built = buildBundle(studio, today, now.toISOString());
  if (built.errors.length > 0) return { ok: false, errors: built.errors };

  const period = reviewPeriod(kind, date, today);
  if (period.from > today) return { ok: false, errors: [`période à venir (${period.from})`] };
  const entries = await loadEntries(join(root, JOURNAL_DIR));
  const bundle = bundleOf(built.files);
  const review = buildReview({ entries, bundle, period });
  const titleOf = (slug: string) => studio.seances.find((s) => s.slug === slug)?.title ?? slug;
  const { objectifs } = await loadObjectifs(root);
  const tests = repereLines({
    reperes: studio.reperes ?? [],
    entries,
    objectifs: objectifs?.map((o) => o.id) ?? [],
    date: period.to,
  });
  const depart = departLines(
    studio.reperes ?? [],
    entries.filter((e) => e.date <= period.to),
  );
  const waiting = unansweredLines(
    unansweredNotes(allNotes(bundle, entries), bundle.reponses ?? []),
  );
  return {
    ok: true,
    text:
      reviewText(review, titleOf) +
      tests.map((l) => `${l}\n`).join("") +
      depart.map((l) => `${l}\n`).join("") +
      waiting.map((l) => `${l}\n`).join(""),
  };
}
