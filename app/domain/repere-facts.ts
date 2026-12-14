import { MOVEMENT_LABELS } from "./body.ts";
import type { JournalEntry } from "./journal.ts";
import { repereViews, type Repere, type RepereView } from "./reperes.ts";
import { OBJECTIFS_PATH } from "./profil.ts";

/** Un repère actif en une ligne : dernière valeur, précédente, suite du chemin, ce qu'il décide. */
function repereLine({ repere, releves, last, next }: RepereView): string {
  const before = releves.at(-2);
  const parts = [
    last ? `${last.text} le ${last.date}` : "jamais mesuré",
    ...(before ? [`avant : ${before.text} le ${before.date}`] : []),
    next ? `prochain palier : ${next}` : "chemin fini",
    ...(repere.objectifs ? [`objectifs : ${repere.objectifs.join(", ")}`] : []),
    ...(repere.movements
      ? [`gestes : ${repere.movements.map((m) => MOVEMENT_LABELS[m]).join(", ")}`]
      : []),
    ...(repere.decides ? [`décide : ${repere.decides}`] : []),
  ];
  return `- ${repere.label} : ${parts.join(" ; ")}`;
}

/**
 * État des repères à une date, pour le coach (`pnpm coach:revue`, lot 16d) : des faits, aucune
 * tendance ni jugement. Les repères en pause ne sont pas montrés et ne couvrent aucun objectif.
 */
export function repereLines(a: {
  reperes: readonly Repere[];
  entries: readonly JournalEntry[];
  /** Ids des objectifs du profil. */
  objectifs: readonly string[];
  date: string;
}): string[] {
  const entries = a.entries.filter((e) => e.date <= a.date);
  const active = repereViews(a.reperes, entries, a.date)
    .filter((v) => !v.paused)
    .sort((x, y) => x.repere.order - y.repere.order);
  const served = new Set(active.flatMap((v) => v.repere.objectifs ?? []));
  const bare = a.objectifs.filter((id) => !served.has(id));
  return [
    ...(active.length > 0
      ? [`Repères suivis au ${a.date} : ${active.length}`, ...active.map(repereLine)]
      : []),
    ...(bare.length > 0 ? [`Objectifs sans repère actif : ${bare.join(", ")}`] : []),
  ];
}

/** Objectifs cités par un repère mais absents du profil : une erreur chacun. */
export const unknownObjectifs = (
  reperes: readonly Repere[],
  objectifs: readonly string[],
): string[] =>
  reperes.flatMap((r) =>
    (r.objectifs ?? [])
      .filter((id) => !objectifs.includes(id))
      .map((id) => `data/reperes/${r.slug}.md : objectif « ${id} » absent de ${OBJECTIFS_PATH}`),
  );
