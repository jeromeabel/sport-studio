import { MOVEMENT_LABELS } from "./body.ts";
import { DAY_NAMES } from "./home.ts";
import { unitOf } from "./dose-edit.ts";
import { minutesText } from "./dose-view.ts";
import { doseText, sorteOf, type PlanContext } from "./plan-grid.ts";
import { phaseRounds, resolveSchedule, type ResolvedWeek } from "./programme.ts";
import { ACTIVITY_LABEL } from "./kit.ts";
import type { Regle } from "./regles.ts";
import { phaseRole } from "./rules.ts";
import {
  DAYS,
  isActivityId,
  type Activity,
  type Day,
  type Dose,
  type Movement,
  type Range,
  type Seance,
  type Step,
} from "./schema.ts";

export type Fix = { label: string } & (
  | { kind: "dose"; week: number; seance: string; step: string; dose: Dose }
  | { kind: "rounds"; week: number; seance: string; step: string; count: number }
  | {
      kind: "minutes";
      week: number;
      day: Day;
      /** L'activité visée : le jour peut en porter plusieurs. */
      item: { activity: Activity; label: string };
      minutes: [number, number];
    }
  | { kind: "test"; from: { week: number; day: Day }; to: Day }
);
export type PlanAlert = {
  /** Genre + jour ou étape + semaine : stable, sans aucun texte de note. */
  key: string;
  title: string;
  why: string;
  origin: string;
  cells: { week: number; day: Day }[];
  fix?: Fix;
};
/** Le même avis sur plusieurs semaines. */
export type AlertGroup = Pick<PlanAlert, "title" | "why" | "origin" | "cells"> & {
  keys: string[];
  weeks: number[];
  fixes: Fix[];
};

const PROJET = "Règle du projet";
const USAGE = "Usage, sans source";
const ORIGINS: Record<Regle["origine"], string> = {
  soignant: "Avis d'un soignant",
  moi: "Choix noté dans Profil",
  usage: USAGE,
};

type Family = "pousser" | "tirer" | "jambes" | "tronc";
const FAMILY_LABEL: Record<Family, string> = {
  pousser: "Pousser",
  tirer: "Tirer",
  jambes: "Jambes",
  tronc: "Tronc",
};
const FAMILY_OF: Record<Movement, Family | null> = {
  pousser: "pousser",
  tirer: "tirer",
  cuisses: "jambes",
  "arriere-hanches": "jambes",
  "cotes-hanches": "jambes",
  mollets: "jambes",
  "tronc-face": "tronc",
  "tronc-cote": "tronc",
  "tronc-rotation": "tronc",
  "rotation-epaule": null,
};
/** Hausse permise d'une semaine à l'autre. */
const LIMITS = { reps: 1, hold: 15, duration: 30, minutes: 10 };

const low = (r: Range): number => (typeof r === "number" ? r : r[0]);
const high = (r: Range): number => (typeof r === "number" ? r : r[1]);
const dayName = (d: Day): string => DAY_NAMES[d].toLowerCase();
const isActive = (st: Step, day: Day): boolean =>
  st.status !== "paused" && (!st.days || st.days.includes(day));

/** `after`, sans dépasser `before` de plus de `limit`. */
function cap(after: Range, before: Range, limit: number): Range {
  const max = high(before) + limit;
  if (typeof after === "number") return Math.min(after, max);
  const top = Math.min(after[1], max);
  const bottom = Math.min(after[0], low(before) + limit, top);
  return bottom === top ? top : [bottom, top];
}

type Slot = { week: number; day: Day; w: ResolvedWeek };

export function planAlerts(c: PlanContext, regles: Regle[]): PlanAlert[] {
  const { weeks } = resolveSchedule(c.programme, c.seances);
  const slots: Slot[] = weeks.flatMap((w) => DAYS.map((day) => ({ week: w.week, day, w })));
  const itemsOf = ({ w, day }: Slot) => w.days[day]?.items ?? [];
  const seancesOf = (s: Slot): Seance[] =>
    itemsOf(s).flatMap((i) =>
      "seance" in i ? (c.seances.find((x) => x.slug === i.seance) ?? []) : [],
    );
  const movementOf = (st: Step): Movement | undefined =>
    c.exercises.find((e) => e.slug === st.slug)?.movement;
  const cell = ({ week, day }: Slot) => ({ week, day });
  const inWeek = (w: ResolvedWeek) => slots.filter((s) => s.w === w);
  /** Couples de jours voisins, du dimanche au lundi compris. */
  const pairs = slots.slice(1).map((now, i) => [slots[i]!, now] as const);

  const setsBySlot = new Map(
    slots.map((s) => {
      const sets: Record<Family, number> = { pousser: 0, tirer: 0, jambes: 0, tronc: 0 };
      for (const seance of seancesOf(s))
        for (const ph of seance.phases) {
          if (phaseRole(ph.title) !== "body") continue;
          const rounds = phaseRounds(ph, s.w.rounds?.[seance.slug])?.count ?? 1;
          for (const st of ph.steps) {
            const movement = movementOf(st);
            const family = movement && FAMILY_OF[movement];
            if (!family || !isActive(st, s.day)) continue;
            sets[family] += high(s.w.doses[seance.slug]?.[st.id]?.sets ?? 1) * rounds;
          }
        }
      return [s, sets] as const;
    }),
  );

  const suite = pairs.flatMap(([before, now]) =>
    (Object.keys(FAMILY_LABEL) as Family[]).flatMap((family): PlanAlert[] => {
      const [a, b] = [setsBySlot.get(before)![family], setsBySlot.get(now)![family]];
      const upper = family === "pousser" || family === "tirer";
      if (a < 3 || b < 3 || (upper && a + b <= 6)) return [];
      return [
        {
          key: `suite:${family}:${now.day}:s${now.week}`,
          title: `${FAMILY_LABEL[family]} : ${dayName(before.day)} et ${dayName(now.day)} de suite`,
          why: `Les mêmes muscles forcent deux jours de suite : ${a} et ${b} séries. Un jour entre les deux leur laisse le temps de récupérer.`,
          origin: PROJET,
          cells: [cell(before), cell(now)],
        },
      ];
    }),
  );

  const double = slots.flatMap((s): PlanAlert[] => {
    const force = itemsOf(s).filter(
      (i) =>
        "seance" in i &&
        sorteOf(i, c) === "force" &&
        !c.seances.find((x) => x.slug === i.seance)?.quick,
    );
    if (force.length < 2) return [];
    return [
      {
        key: `double:${s.day}:s${s.week}`,
        title: `Deux séances de force le ${dayName(s.day)}`,
        why: "La deuxième se fait avec de la fatigue, le geste est moins propre.",
        origin: PROJET,
        cells: [cell(s)],
      },
    ];
  });

  const WHY_RISE = "La marche est haute. D'habitude, une seule petite hausse à la fois.";
  const rise = (key: string, title: string, at: Slot[], fix: Fix | null): PlanAlert => ({
    key: `hausse:${key}`,
    title,
    why: fix ? WHY_RISE : `${WHY_RISE} Voir avec le soignant.`,
    origin: PROJET,
    cells: at.map(cell),
    ...(fix && { fix }),
  });

  /** Semaines où l'étape se fait, chacune avec ses jours. */
  const stepSlots = (seance: Seance, st: Step): Slot[][] =>
    weeks
      .map((w) => inWeek(w).filter((s) => seancesOf(s).includes(seance) && isActive(st, s.day)))
      .filter((days) => days.length > 0);
  const planned = c.seances.filter((x) => slots.some((s) => seancesOf(s).includes(x)));

  const doseRises = planned.flatMap((seance) =>
    seance.phases
      .flatMap((ph) => ph.steps)
      .flatMap((st) => {
        const at = stepSlots(seance, st);
        return at.slice(1).flatMap((days, i): PlanAlert[] => {
          const { week, w } = days[0]!;
          const from = at[i]![0]!.w.doses[seance.slug]?.[st.id];
          const to = w.doses[seance.slug]?.[st.id];
          const dose = from && to && cappedDose(from, to);
          if (!dose) return [];
          return [
            rise(
              `${seance.slug}/${st.id}:s${week}`,
              `${st.label} : de ${doseText(from)} à ${doseText(to)}`,
              days,
              st.status === "caution"
                ? null
                : {
                    kind: "dose",
                    week,
                    seance: seance.slug,
                    step: st.id,
                    dose,
                    label: `Mettre ${doseText(dose)}`,
                  },
            ),
          ];
        });
      }),
  );

  const roundRises = planned.flatMap((seance) =>
    seance.phases.flatMap((ph) => {
      const first = ph.steps.find((st) => st.status !== "paused");
      if (!ph.rounds || !first) return [];
      const at = weeks
        .map((w) => inWeek(w).filter((s) => seancesOf(s).includes(seance)))
        .filter((days) => days.length > 0);
      const count = (s: Slot) => phaseRounds(ph, s.w.rounds?.[seance.slug])!.count;
      return at.slice(1).flatMap((days, i): PlanAlert[] => {
        const [from, to] = [count(at[i]![0]!), count(days[0]!)];
        if (to - from <= 1) return [];
        const { week } = days[0]!;
        return [
          rise(
            `${seance.slug}/${first.id}/tours:s${week}`,
            `${seance.title} : de ${from} tour${from > 1 ? "s" : ""} à ${to} tours`,
            days,
            ph.steps.some((st) => st.status === "caution")
              ? null
              : {
                  kind: "rounds",
                  week,
                  seance: seance.slug,
                  step: first.id,
                  count: from + 1,
                  label: `Mettre ${from + 1} tours`,
                },
          ),
        ];
      });
    }),
  );

  const minutesAt = (s: Slot) =>
    itemsOf(s).flatMap((i) =>
      "activity" in i && i.minutes ? [{ id: i.activity, label: i.label, minutes: i.minutes }] : [],
    );
  const minuteRises = slots.flatMap((s) =>
    minutesAt(s).flatMap(({ id, label, minutes }): PlanAlert[] => {
      const same = (x: Slot) => minutesAt(x).find((m) => m.id === id)?.minutes;
      const last = weeks.filter((w) => w.week < s.week && inWeek(w).some(same)).at(-1);
      if (!last) return [];
      const past = inWeek(last);
      // Jour déplacé : la plus longue de la semaine d'avant.
      const from =
        same(past.find((x) => x.day === s.day)!) ??
        past
          .map(same)
          .filter((m) => m !== undefined)
          .reduce((a, b) => (b[1] > a[1] ? b : a));
      if (minutes[1] - from[1] <= LIMITS.minutes) return [];
      const capped: [number, number] = [
        Math.min(minutes[0], from[0] + LIMITS.minutes),
        from[1] + LIMITS.minutes,
      ];
      return [
        rise(
          `${id}:${s.day}:s${s.week}`,
          `${label} : de ${minutesText(from)} à ${minutesText(minutes)}`,
          [s],
          {
            kind: "minutes",
            week: s.week,
            day: s.day,
            item: { activity: id, label },
            minutes: capped,
            label: `Mettre ${minutesText(capped)}`,
          },
        ),
      ];
    }),
  );

  const equilibre = weeks.flatMap((w): PlanAlert[] => {
    const days = inWeek(w);
    const total = (f: Family) => days.reduce((n, s) => n + setsBySlot.get(s)![f], 0);
    if (total("pousser") <= total("tirer") + 1) return [];
    return [
      {
        key: `equilibre:s${w.week}`,
        title: "Pousser prend plus de place que tirer",
        why: `Dans la semaine : ${total("pousser")} et ${total("tirer")} séries. Usage courant : au moins autant de séries pour le dos que pour la poitrine.`,
        origin: USAGE,
        cells: days.filter((s) => setsBySlot.get(s)!.pousser > 0).map(cell),
      },
    ];
  });

  const tests = weeks.flatMap((w): PlanAlert[] => {
    const planned = (s: Slot) =>
      (c.programme.tests ?? []).some((t) => t.week === s.week && t.day === s.day);
    const bilan = (s: Slot) =>
      seancesOf(s).some((x) =>
        x.phases.some((ph) =>
          ph.steps.some((st) => st.repere !== undefined && isActive(st, s.day)),
        ),
      );
    const days = inWeek(w).filter((s) => planned(s) || bilan(s));
    if (days.length <= 2) return [];
    // Un seul test prévu par jour : la place libre est un jour de bilan qui n'en porte pas encore.
    const from = days.find((s) => planned(s) && !bilan(s));
    const to = days.find((s) => bilan(s) && !planned(s));
    return [
      {
        key: `tests:s${w.week}`,
        title: `${days.length} jours de tests dans la semaine`,
        why: "Un test fatigue et demande de l'attention. Deux jours par semaine au plus.",
        origin: PROJET,
        cells: days.map(cell),
        ...(from &&
          to && {
            fix: {
              kind: "test" as const,
              from: cell(from),
              to: to.day,
              label: `Déplacer au ${dayName(to.day)}`,
            },
          }),
      },
    ];
  });

  const perso = regles.flatMap((r): PlanAlert[] => {
    const name = isActivityId(r.cible)
      ? ACTIVITY_LABEL[r.cible]
      : (c.seances.find((s) => s.slug === r.cible)?.title ??
        c.exercises.find((e) => e.slug === r.cible)?.name ??
        MOVEMENT_LABELS[r.cible as Movement] ??
        r.cible);
    const has = (s: Slot): boolean =>
      itemsOf(s).some((i) => ("seance" in i ? i.seance : i.activity) === r.cible) ||
      seancesOf(s).some((x) =>
        x.phases.some((ph) =>
          ph.steps.some(
            (st) => isActive(st, s.day) && (st.slug === r.cible || movementOf(st) === r.cible),
          ),
        ),
      );
    const alert = (at: string, title: string, cells: Slot[], fix?: Fix): PlanAlert => ({
      key: `perso:${r.id}:${at}`,
      title: `${name} : ${title}`,
      why: r.pourquoi,
      origin: ORIGINS[r.origine],
      cells: cells.map(cell),
      ...(fix && { fix }),
    });
    const max = r.valeur ?? Infinity;
    switch (r.genre) {
      case "pas-de-suite":
        return pairs
          .filter(([a, b]) => has(a) && has(b))
          .map(([a, b]) =>
            alert(`${b.day}:s${b.week}`, `${dayName(a.day)} et ${dayName(b.day)} de suite`, [a, b]),
          );
      case "max-semaine":
      case "attente":
        return weeks.flatMap((w) => {
          const days = inWeek(w).filter(has);
          if (r.genre === "attente")
            return days.length > 0 ? [alert(`s${w.week}`, "en attente", days)] : [];
          return days.length > max
            ? [alert(`s${w.week}`, `${days.length} jours dans la semaine, ${max} au plus`, days)]
            : [];
        });
      case "max-minutes":
        return slots.flatMap((s) => {
          const over = minutesAt(s).find((m) => m.id === r.cible && m.minutes[1] > max);
          if (!over) return [];
          const minutes: [number, number] = [Math.min(over.minutes[0], max), max];
          return [
            alert(`${s.day}:s${s.week}`, `plus de ${max} min`, [s], {
              kind: "minutes",
              week: s.week,
              day: s.day,
              item: { activity: over.id, label: over.label },
              minutes,
              label: `Mettre ${minutesText(minutes)}`,
            }),
          ];
        });
    }
  });

  const weekOf = (a: PlanAlert) => a.cells.at(-1)!.week;
  return [
    ...perso,
    ...suite,
    ...double,
    ...doseRises,
    ...roundRises,
    ...minuteRises,
    ...equilibre,
    ...tests,
  ].sort((a, b) => weekOf(a) - weekOf(b));
}

/** Dose ramenée à la hausse permise ; `null` : la hausse l'est déjà, ou rien à comparer. */
function cappedDose(from: Dose, to: Dose): Dose | null {
  const unit = unitOf(to);
  if (unit !== unitOf(from)) return null;
  const [a, b] = unit ? [from[unit]!, to[unit]!] : [0, 0];
  const more = high(b) - high(a);
  const sets = high(to.sets ?? 1) - high(from.sets ?? 1);
  const limit = unit ? LIMITS[unit] : 0;
  if (sets <= 1 && more <= limit && !(sets > 0 && more > 0)) return null;
  const amount = unit && { [unit]: cap(b, a, sets > 0 ? 0 : limit) };
  return { ...to, ...(sets > 0 && { sets: cap(to.sets!, from.sets ?? 1, 1) }), ...amount };
}

/** « C'est voulu » : les avis tus d'un côté, les autres de l'autre ; une clé sans avis est ignorée. */
export function splitAlerts(
  alerts: PlanAlert[],
  voulu: string[],
): { open: PlanAlert[]; meant: PlanAlert[] } {
  const isMeant = (a: PlanAlert) => voulu.includes(a.key);
  return { open: alerts.filter((a) => !isMeant(a)), meant: alerts.filter(isMeant) };
}

/** Un seul point pour le même avis répété d'une semaine à l'autre. */
export function groupAlerts(alerts: PlanAlert[]): AlertGroup[] {
  const groups = new Map<string, AlertGroup>();
  for (const a of alerts) {
    const id = `${a.key.replace(/:s\d+$/, "")}|${a.title}`;
    const g = groups.get(id) ?? {
      title: a.title,
      why: a.why,
      origin: a.origin,
      cells: [],
      keys: [],
      weeks: [],
      fixes: [],
    };
    g.keys.push(a.key);
    g.weeks.push(a.cells.at(-1)!.week);
    g.cells.push(...a.cells);
    if (a.fix) g.fixes.push(a.fix);
    groups.set(id, g);
  }
  return [...groups.values()];
}
