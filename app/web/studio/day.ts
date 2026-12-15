import { formatDose } from "../../domain/dose-view";
import { resolveSchedule } from "../../domain/programme";
import type { Programme, Seance } from "../../domain/schema";
import { dayOf, principalItem } from "../../domain/week";
import { currentWeek, weeksLabel } from "./programme";

export type DayPanelDose = {
  label: string;
  dose: string;
  /** N° (1-based) du dernier bloc qui a changé cette dose, jusqu'au bloc du jour. */
  changedBy?: number;
  caution: boolean;
  paused: boolean;
};

export type DayPanelModel = {
  /** « Jeudi 3 décembre » */
  title: string;
  /** « Aujourd'hui · semaine 1 · bloc 1 (semaines 1 et 2) » */
  subtitle: string;
  /** Bloc dont la semaine type porte ce jour : celui que l'hôte modifie. */
  blockIndex: number;
  main?: {
    slug: string;
    title: string;
    type?: string;
    count: number;
    doses: DayPanelDose[];
  };
  /** Clé du jour quand c'est une activité (pas de dose) ; exclusive avec `main`. */
  mainActivity?: { label: string };
  /** Éléments hors clé ; `index` = position dans `items` du jour. */
  optionals: { index: number; label: string }[];
  note: string;
  /** Tests prévus ce jour-là (lecture seule) : slug du test. */
  tests: string[];
};

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const dateLabel = (iso: string): string =>
  capitalize(
    new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(new Date(`${iso}T00:00:00Z`)),
  );

/**
 * Jour `date` d'un programme : clé, doses de la semaine résolues, optionnels, note. `null` hors
 * programme. Ne modifie rien ; l'hôte applique les changements au `days` du bloc `blockIndex`.
 */
export function dayPanelModel(
  p: Programme,
  seances: Seance[],
  date: string,
  today: string,
): DayPanelModel | null {
  const week = currentWeek(p, date);
  if (week === null) return null;
  const w = resolveSchedule(p, seances).weeks[week - 1];
  if (!w) return null;
  const day = dayOf(date);
  const blockIndex = w.block - 1;
  const first = p.blocks.slice(0, blockIndex).reduce((n, b) => n + b.weeks, 0) + 1;
  const block = p.blocks[blockIndex]!;
  const plan = w.days[day] ?? { items: [] };
  const key = principalItem(plan);
  const bySlug = new Map(seances.map((s) => [s.slug, s]));

  const keySeance = key && "seance" in key ? key : undefined;
  const seance = keySeance ? bySlug.get(keySeance.seance) : undefined;
  const changedBy = (slug: string, step: string): number | undefined =>
    p.blocks
      .slice(0, blockIndex + 1)
      .map((b, i) =>
        i > 0 && b.changes.some((c) => c.seance === slug && c.step === step) ? i + 1 : 0,
      )
      .filter((k) => k > 0)
      .at(-1);

  const doses = (seance?.phases.flatMap((ph) => ph.steps) ?? [])
    .filter((st) => !st.days || st.days.includes(day))
    .flatMap((st): DayPanelDose[] => {
      const dose = w.doses[seance!.slug]?.[st.id];
      const paused = st.status === "paused";
      if (!dose && !paused) return [];
      const by = changedBy(seance!.slug, st.id);
      return [
        {
          label: st.label,
          dose: dose ? formatDose(dose) : "",
          ...(by !== undefined ? { changedBy: by } : {}),
          caution: st.status === "caution",
          paused,
        },
      ];
    });

  const where = `semaine ${week} · bloc ${w.block} (${weeksLabel(first, first + block.weeks - 1)})`;
  return {
    title: dateLabel(date),
    subtitle: date === today ? `Aujourd'hui · ${where}` : capitalize(where),
    blockIndex,
    ...(key && "activity" in key ? { mainActivity: { label: key.label } } : {}),
    ...(keySeance
      ? {
          main: {
            slug: keySeance.seance,
            title: seance?.title ?? keySeance.seance,
            ...(seance?.type ? { type: seance.type } : {}),
            count: doses.filter((d) => !d.paused).length,
            doses,
          },
        }
      : {}),
    optionals: plan.items.flatMap((it, index) =>
      it === key
        ? []
        : [
            {
              index,
              label: "seance" in it ? (bySlug.get(it.seance)?.title ?? it.seance) : it.label,
            },
          ],
    ),
    note: plan.note ?? "",
    tests: (p.tests ?? []).filter((t) => t.week === week && t.day === day).map((t) => t.repere),
  };
}
