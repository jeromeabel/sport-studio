import type { Bundle } from "./bundle.ts";
import { minutesText, type Adjustment } from "./dose-view.ts";
import { DAY_NAMES } from "./home.ts";
import type { ActivityEntry, ImprevuEntry, JournalEntry, SeanceEntry } from "./journal.ts";
import { ACTIVITY_EQUIPMENT, formatKit } from "./kit.ts";
import { buildPlan, exerciseAt, planEquipment, planPlace } from "./player.ts";
import { effortText } from "./parcours.ts";
import type { Activity, DayItem, SeanceType } from "./schema.ts";
import {
  dayOf,
  effectiveItems,
  imprevuFor,
  principalItem,
  programmeWeek,
  sameActivity,
} from "./week.ts";

export type CardSubject =
  | {
      kind: "seance";
      slug: string;
      title: string;
      type?: SeanceType;
      /** Séance « chaque jour » : choisit la couverture (mobilité quotidienne). */
      daily?: boolean;
      minutes?: number;
      exercises: number;
      /** Bilan : nombre de tests (échauffement non compté) ; absent pour une autre séance. */
      tests?: number;
      kit: string;
    }
  | {
      kind: "activity";
      activity?: Activity;
      label: string;
      /** Minutes prévues cette semaine-là, s'il y en a. */
      planned?: [number, number];
    };

/** Élément prévu remplacé (séance ou activité) : `slug` (slug de séance ou identifiant d'activité) pour le journal et les routes, `title` pour l'affichage. */
export type Replaced = { slug: string; title: string };

export type DayCard =
  | { state: "empty" }
  | { state: "planned"; subject: CardSubject; replaces?: Replaced }
  | { state: "running"; subject: CardSubject; at: number; of: number }
  | {
      state: "done";
      subject: CardSubject;
      entryId: string;
      minutes?: number;
      /** Activité : distance notée. */
      km?: number;
      done?: number;
      of?: number;
      replaces?: Replaced;
      declared: boolean;
    }
  | {
      state: "stopped";
      subject: CardSubject;
      entryId: string;
      minutes: number;
      done: number;
      of: number;
      resumeAt?: number;
    }
  | { state: "dropped"; subject: CardSubject; imprevuId: string }
  | { state: "moved"; subject: CardSubject; imprevuId: string; to: string };

export type CardSession = {
  seance: string;
  date: string;
  plan: readonly { step: { id: string } }[];
  state: { stepIndex: number; finished: boolean };
};

/** Séance en cours (ligne du stockage) vue par la carte : seulement ce qu'elle lit. */
export function cardSession(row: CardSession | null | undefined): CardSession | null {
  if (!row) return null;
  return {
    seance: row.seance,
    date: row.date,
    plan: row.plan,
    state: { stepIndex: row.state.stepIndex, finished: row.state.finished },
  };
}

/** L'instant `at` vient-il après l'arrêt de cette séance ? */
const isAfter = (at: string, stopped: SeanceEntry): boolean =>
  Date.parse(at) > Date.parse(stopped.updatedAt ?? stopped.startedAt);

export function dayCard(a: {
  bundle: Bundle;
  entries: JournalEntry[];
  adjustments: Adjustment[];
  date: string;
  today: string;
  week: number | null;
  session: CardSession | null;
}): DayCard {
  const { bundle, entries } = a;
  if (!bundle.programme) return { state: "empty" };
  const day = dayOf(a.date);
  const pw = programmeWeek(bundle.programme, a.date);
  if (pw.phase !== "during") return { state: "empty" };
  const plan = pw.plan.days[day];
  const main: DayItem | undefined = principalItem({
    items: effectiveItems(plan, a.date, entries, bundle),
  });
  if (!main) return { state: "empty" };

  const replaced = (slug: string): Replaced => ({
    slug,
    title: bundle.seances.find((s) => s.slug === slug)?.title ?? slug,
  });
  const seanceSubject = (slug: string): CardSubject => {
    const seance = bundle.seances.find((s) => s.slug === slug);
    const steps = buildPlan({
      bundle,
      seance: slug,
      day,
      week: a.week,
      adjustments: a.adjustments,
      today: a.date,
    });
    const tests = steps.filter((p) => p.step.repere !== undefined).length;
    return {
      kind: "seance",
      slug,
      title: seance?.title ?? slug,
      ...(seance?.type !== undefined && { type: seance.type }),
      ...(seance?.daily && { daily: true }),
      ...(seance?.minutes !== undefined && { minutes: seance.minutes }),
      exercises: steps.length,
      ...(tests > 0 && { tests }),
      kit: formatKit(planEquipment(steps), planPlace(steps)),
    };
  };

  const doneFrom = (
    finished: SeanceEntry | ActivityEntry,
    replaces: Replaced | undefined,
  ): DayCard => {
    if (finished.kind === "activity")
      return {
        state: "done",
        subject: {
          kind: "activity",
          ...(finished.activity !== undefined && { activity: finished.activity }),
          label: finished.label,
        },
        entryId: finished.id,
        ...(finished.durationMin !== undefined && { minutes: finished.durationMin }),
        ...(finished.distanceKm !== undefined && { km: finished.distanceKm }),
        ...(replaces && { replaces }),
        declared: false,
      };
    const declared = finished.status === "declared";
    return {
      state: "done",
      subject: seanceSubject(finished.seance),
      entryId: finished.id,
      declared,
      ...(!declared && {
        minutes: Math.round(finished.durationSec / 60),
      }),
      ...(!declared &&
        finished.steps.length > 0 && {
          done: finished.steps.filter((x) => x.state === "done").length,
          of: finished.steps.length,
        }),
      ...(replaces && { replaces }),
    };
  };

  if (!("seance" in main)) {
    const subject: CardSubject = {
      kind: "activity",
      activity: main.activity,
      label: main.label,
      ...(main.minutes && { planned: main.minutes }),
    };
    // Même règle que `isItemDone` : `sameActivity` (identifiant, ou libellé sans identifiant).
    const e = entries.findLast(
      (x): x is ActivityEntry =>
        x.kind === "activity" && x.date === a.date && sameActivity(x, main),
    );
    if (e)
      return {
        state: "done",
        subject,
        entryId: e.id,
        ...(e.durationMin !== undefined && { minutes: e.durationMin }),
        ...(e.distanceKm !== undefined && { km: e.distanceKm }),
        declared: false,
      };
    const by = entries.findLast(
      (x): x is SeanceEntry | ActivityEntry =>
        main.activity !== undefined &&
        (x.kind === "activity" || (x.kind === "seance" && x.status !== "stopped")) &&
        x.date === a.date &&
        x.replaces === main.activity,
    );
    if (by) return doneFrom(by, { slug: main.activity, title: main.label });
    // Pas faite : reportée ou retirée par « Modifier », comme une séance.
    const change = imprevuFor(entries, a.date, main.activity);
    if (change?.choice === "moved" && change.to !== undefined)
      return { state: "moved", subject, imprevuId: change.id, to: change.to };
    if (change) return { state: "dropped", subject, imprevuId: change.id };
    return { state: "planned", subject };
  }

  const slug = main.seance;
  const imprevu: ImprevuEntry | undefined = imprevuFor(entries, a.date, slug);
  const replacement = imprevu?.choice === "replaced" ? imprevu.replacement : undefined;

  const same = entries.filter(
    (e): e is SeanceEntry => e.kind === "seance" && e.date === a.date && e.seance === slug,
  );
  const lastStopped = same.findLast((e) => e.status === "stopped");
  // Arrêtée, puis « Modifier » : le choix fait après l'arrêt l'emporte (reporter, changer, retirer).
  const stopped =
    lastStopped && imprevu?.updatedAt !== undefined && isAfter(imprevu.updatedAt, lastStopped)
      ? undefined
      : lastStopped;

  // 1. Séance en cours, aujourd'hui seulement (une séance finie est déjà au journal). Une séance
  // arrêtée l'emporte sur sa propre reprise, pas sur une autre séance choisie pour la remplacer.
  const s = a.session;
  if (
    s &&
    !s.state.finished &&
    s.state.stepIndex < s.plan.length &&
    a.date === a.today &&
    s.date === a.date &&
    (s.seance === slug ? !lastStopped : s.seance === replacement)
  ) {
    const subject = seanceSubject(s.seance);
    const { n, of } = exerciseAt(s.plan, s.state.stepIndex);
    return { state: "running", subject, at: n, of };
  }

  // 2. Entrée qui rend l'élément principal fait (séance du slug, puis `replaces`).
  const replacing = entries.filter(
    (e) =>
      (e.kind === "seance" || e.kind === "activity") && e.date === a.date && e.replaces === slug,
  );
  const finished =
    same.findLast((e) => e.status !== "stopped") ??
    replacing.findLast(
      (e): e is SeanceEntry | ActivityEntry => e.kind !== "seance" || e.status !== "stopped",
    );
  if (finished)
    return doneFrom(
      finished,
      finished.kind === "seance" && finished.seance === slug ? undefined : replaced(slug),
    );

  // 3. Arrêtée.
  if (stopped) {
    const resumable = s !== null && s.seance === slug && s.date === a.date && !s.state.finished;
    return {
      state: "stopped",
      subject: seanceSubject(slug),
      entryId: stopped.id,
      minutes: Math.round(stopped.durationSec / 60),
      done: stopped.steps.filter((x) => x.state === "done").length,
      of: stopped.plannedSteps ?? stopped.steps.length,
      ...(resumable && { resumeAt: exerciseAt(s.plan, s.state.stepIndex).n }),
    };
  }

  // 4. Imprévu.
  if (imprevu) {
    if (imprevu.choice === "moved" && imprevu.to !== undefined)
      return {
        state: "moved",
        subject: seanceSubject(slug),
        imprevuId: imprevu.id,
        to: imprevu.to,
      };
    if (replacement !== undefined)
      return { state: "planned", subject: seanceSubject(replacement), replaces: replaced(slug) };
    return { state: "dropped", subject: seanceSubject(slug), imprevuId: imprevu.id };
  }

  return { state: "planned", subject: seanceSubject(slug) };
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
/** « 4 exercices sur 9 » ; aucun fait → « 9 exercices » (jamais « 0 exercice sur 9 »). */
const doneOf = (done: number, of: number) =>
  done === 0 ? plural(of, "exercice") : `${plural(done, "exercice")} sur ${of}`;
const join = (parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/** Mode d'affichage d'un jour : aujourd'hui, un jour passé, un jour à venir. */
export type DayMode = "today" | "past" | "future";

/** État d'un élément retiré, selon le jour (ligne de la carte). */
export const DROP_LABEL: Record<DayMode, string> = {
  today: "Pas aujourd'hui",
  past: "Pas faite",
  future: "Pas ce jour-là",
};

/**
 * État du jour, à droite du surtitre de la carte : toujours à la même place, en toutes lettres.
 * Rien pour une séance encore à faire (aujourd'hui ou à venir).
 */
/**
 * Ton de la pastille d'état de la carte du jour : faite, arrêtée et en cours ont chacune leur
 * couleur de statut (en contour) ; `open` (pas notée, retirée, décalée) reste neutre.
 */
export type StatusTone = "done" | "stopped" | "running" | "open";

export function cardStatus(
  card: DayCard,
  mode: DayMode,
): { label: string; tone: StatusTone } | null {
  switch (card.state) {
    case "empty":
      return null;
    case "planned":
      // Jour passé sans nouvelle : ni faite ni « pas faite », on ne sait pas.
      return mode === "past" ? { label: "Pas notée", tone: "open" } : null;
    case "running":
      return { label: "En cours", tone: "running" };
    case "done":
      return { label: card.subject.kind === "activity" ? "Fait" : "Faite", tone: "done" };
    case "stopped":
      return { label: "Arrêtée", tone: "stopped" };
    case "dropped":
      return { label: DROP_LABEL[mode], tone: "open" };
    case "moved":
      // Le jour d'arrivée est dans l'étiquette : la ligne d'info reste celle de la carte prévue.
      return { label: `À ${DAY_NAMES[dayOf(card.to)].toLowerCase()}`, tone: "open" };
  }
}

/** Titre de l'élément prévu remplacé : « Remplace … », barré, sur sa propre ligne de la carte. */
export function cardReplaces(card: DayCard): string | null {
  return (card.state === "planned" || card.state === "done") && card.replaces !== undefined
    ? card.replaces.title
    : null;
}

/** « 40 min · 6,34 km » : ce qui est noté d'un élément fait. */
const effort = (card: { minutes?: number; km?: number }): string =>
  effortText({
    ...(card.minutes !== undefined && { durationMin: card.minutes }),
    ...(card.km !== undefined && { distanceKm: card.km }),
  });

const duration = (card: DayCard): string | false =>
  card.state !== "empty" &&
  card.subject.kind === "seance" &&
  card.subject.minutes !== undefined &&
  `${card.subject.minutes} min`;

/**
 * Durée de la carte : celle de la séance dans tous les états (réelle une fois faite ou arrêtée),
 * pour que la carte garde ses lignes d'un état à l'autre. Une activité n'en a pas : sa durée
 * faite passe dans le résumé (`cardSummary`).
 */
export function cardMinutes(card: DayCard): number | undefined {
  if (card.state === "empty" || card.subject.kind !== "seance") return undefined;
  if (card.state === "stopped") return card.minutes;
  if (card.state === "done") return card.minutes ?? card.subject.minutes;
  return card.subject.minutes;
}

/** Jour sans rien de prévu : un mot court, le même toute la journée, différent d'un jour à l'autre. */
const FREE_TITLES = ["Jour libre", "Rien au programme", "Place libre"];
export function freeTitle(date: string, mode: DayMode): string {
  const list = mode === "today" ? [...FREE_TITLES, "À la cool aujourd'hui"] : FREE_TITLES;
  return list[Number(date.slice(8, 10)) % list.length]!;
}

/**
 * Ligne de résumé, sous le titre. `short` (carte du jour) : seulement ce que l'état (`cardStatus`)
 * et la ligne « Remplace … » (`cardReplaces`) ne disent pas déjà ; la durée est à part (`cardMinutes`). Sinon (calendrier) : tout sur une
 * ligne, état compris.
 */
export function cardSummary(card: DayCard, mode: DayMode = "today", short = false): string {
  switch (card.state) {
    case "empty":
      return "Rien de prévu";
    case "dropped":
      // Court : la même ligne que prévue, la carte ne bouge pas quand on la retire.
      return short ? plannedLine(card.subject, mode) : DROP_LABEL[mode];
    case "moved":
      // Court : idem, le jour d'arrivée est dans l'étiquette (`cardStatus`).
      return short
        ? plannedLine(card.subject, mode)
        : `Mise à ${DAY_NAMES[dayOf(card.to)].toLowerCase()}`;
    case "running":
      return `Exercice ${card.at} sur ${card.of}`;
    case "planned": {
      const s = card.subject;
      return join([
        !short && mode === "past" && "Pas notée",
        !short && duration(card),
        s.kind === "activity" && s.planned && minutesText(s.planned),
        s.kind === "seance" &&
          (s.tests
            ? plural(s.tests, "test")
            : !short && s.exercises > 0 && plural(s.exercises, "exercice")),
        s.kind === "seance" ? s.kit : formatKit(s.activity ? ACTIVITY_EQUIPMENT[s.activity] : []),
        !short && card.replaces !== undefined && `remplace ${card.replaces.title}`,
      ]);
    }
    case "done":
      // Court : toujours une ligne, à la place de celle de la carte prévue.
      if (short) {
        if (card.subject.kind === "activity")
          return effort(card) || plannedLine(card.subject, mode);
        return card.done !== undefined && card.of !== undefined
          ? doneOf(card.done, card.of)
          : plannedLine(card.subject, mode);
      }
      return join([
        card.subject.kind === "activity" ? "Fait" : "Faite",
        effort(card),
        card.done !== undefined && card.of !== undefined && doneOf(card.done, card.of),
        card.replaces !== undefined && `remplace ${card.replaces.title}`,
      ]);
    case "stopped":
      if (short)
        return card.resumeAt !== undefined
          ? `Exercice ${card.resumeAt} sur ${card.of}`
          : doneOf(card.done, card.of);
      return join(["Arrêtée", `${card.minutes} min`, doneOf(card.done, card.of)]);
  }
}

/** Ligne d'info de la carte prévue (tests ou matériel), gardée quand la carte change d'état. */
function plannedLine(subject: CardSubject, mode: DayMode): string {
  return cardSummary({ state: "planned", subject }, mode, true);
}
