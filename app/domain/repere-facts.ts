import { MOVEMENT_LABELS } from "./body.ts";
import { departMissing, departReperes, levels } from "./depart.ts";
import { isLive, type JournalEntry, type ReleveEntry } from "./journal.ts";
import {
  conditionsText,
  GROUP_TITLES,
  repereViews,
  reperePart,
  type Repere,
  type RepereView,
} from "./reperes.ts";
import { OBJECTIFS_PATH } from "./profil.ts";

const MODE_SUFFIX = { declare: " (déclaré)", inconnu: " (à tester)", passe: " (passé, à revoir)" };

const withMode = (e: ReleveEntry): string => `${e.text}${e.mode ? MODE_SUFFIX[e.mode] : ""}`;

/** Un repère actif en une ligne : dernière valeur, précédente, suite du chemin, ce qu'il décide. */
function repereLine({ repere, releves, last, next }: RepereView): string {
  const before = releves.at(-2);
  const parts = [
    last ? `${withMode(last)} le ${last.date}${conditionsText(last)}` : "jamais mesuré",
    ...(before ? [`avant : ${withMode(before)} le ${before.date}${conditionsText(before)}`] : []),
    ...(repere.paliers.length > 0 ? [next ? `prochain palier : ${next}` : "chemin fini"] : []),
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

/**
 * Bilan de départ pour le coach (lot 18) : fait (date où il s'est complété) ou manquant, puis le
 * niveau courant de chaque repère, groupé par geste (sans geste : sous sa partie). `[]` sans
 * repère de départ.
 */
export function departLines(
  reperes: readonly Repere[],
  entries: readonly JournalEntry[],
): string[] {
  const required = departReperes(reperes);
  if (required.length === 0) return [];
  const missing = departMissing(reperes, entries);
  const live = entries.filter((e): e is ReleveEntry => e.kind === "releve" && isLive(e));
  const doneOn = required
    .map(
      (r) =>
        live
          .filter((e) => e.repere === r.slug)
          .map((e) => e.date)
          .sort()[0]!,
    )
    .sort()
    .at(-1);
  const head =
    missing.length === 0
      ? `Bilan de départ : fait le ${doneOn}`
      : `Bilan de départ : manquant (${missing.length} ${missing.length === 1 ? "test" : "tests"})`;

  const groups = new Map<string, string[]>();
  const sorted = levels(reperes, entries).sort((a, b) => a.repere.order - b.repere.order);
  for (const l of sorted) {
    const item = `${l.repere.label} ${withMode({ ...l.releve, text: l.text })}`;
    const titles = l.repere.movements?.length
      ? l.repere.movements.map((m) => MOVEMENT_LABELS[m])
      : [GROUP_TITLES[reperePart(l.repere)]];
    for (const t of titles) groups.set(t, [...(groups.get(t) ?? []), item]);
  }
  return [
    head,
    ...(groups.size > 0 ? ["Niveau par geste"] : []),
    ...[...groups].map(([title, items]) => `- ${title} : ${items.join(" ; ")}`),
  ];
}
