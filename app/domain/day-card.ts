import type { Bundle } from "./bundle.ts";
import type { Adjustment } from "./dose-view.ts";
import { DAY_NAMES } from "./home.ts";
import type { ActivityEntry, ImprevuEntry, JournalEntry, SeanceEntry } from "./journal.ts";
import { ACTIVITY_EQUIPMENT, formatKit } from "./kit.ts";
import { buildPlan, planEquipment, planPlace } from "./player.ts";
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
      kit: string;
    }
  | { kind: "activity"; activity?: Activity; label: string };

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
  plan: readonly unknown[];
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
    return {
      kind: "seance",
      slug,
      title: seance?.title ?? slug,
      ...(seance?.type !== undefined && { type: seance.type }),
      ...(seance?.daily && { daily: true }),
      ...(seance?.minutes !== undefined && { minutes: seance.minutes }),
      exercises: steps.length,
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
    return { state: "planned", subject };
  }

  const slug = main.seance;
  const imprevu: ImprevuEntry | undefined = imprevuFor(entries, a.date, slug);
  const replacement = imprevu?.choice === "replaced" ? imprevu.replacement : undefined;

  const same = entries.filter(
    (e): e is SeanceEntry => e.kind === "seance" && e.date === a.date && e.seance === slug,
  );
  const stopped = same.findLast((e) => e.status === "stopped");

  // 1. Séance en cours, aujourd'hui seulement (une séance finie est déjà au journal). Une séance
  // arrêtée l'emporte sur sa propre reprise, pas sur une autre séance choisie pour la remplacer.
  const s = a.session;
  if (
    s &&
    !s.state.finished &&
    s.state.stepIndex < s.plan.length &&
    a.date === a.today &&
    s.date === a.date &&
    (s.seance === slug ? !stopped : s.seance === replacement)
  ) {
    const subject = seanceSubject(s.seance);
    return { state: "running", subject, at: s.state.stepIndex + 1, of: s.plan.length };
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
      ...(resumable && { resumeAt: s.state.stepIndex + 1 }),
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
/** « 4 / 5 exercices » : tient sur une ligne de la carte à 360 px. */
const doneOfShort = (done: number, of: number) =>
  done === 0 ? plural(of, "exercice") : `${done} / ${plural(of, "exercice")}`;
const join = (parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" · ");

/** Mode d'affichage d'un jour : aujourd'hui, un jour passé, un jour à venir. */
export type DayMode = "today" | "past" | "future";

/** Libellé de « laisser tomber » selon le jour (geste et ligne de la carte). */
export const DROP_LABEL: Record<DayMode, string> = {
  today: "Pas aujourd'hui",
  past: "Pas faite",
  future: "Pas ce jour-là",
};

/** « à la place de … » : l'élément prévu remplacé, sur sa propre ligne de la carte. */
export function cardReplaces(card: DayCard): string | null {
  return (card.state === "planned" || card.state === "done") && card.replaces !== undefined
    ? `à la place de ${card.replaces.title}`
    : null;
}

/**
 * Ligne de résumé, sous le titre de la carte. `short` (carte illustrée du jour, lots 14a et
 * 14d) : « durée · matériel », sans le nombre d'exercices, que la fiche donne déjà ; faite =
 * « 4 / 5 exercices » ; arrêtée avec reprise = « Arrêtée · exercice 2 sur 5 » ; « à la place
 * de … » passe sur sa ligne (`cardReplaces`).
 */
export function cardSummary(card: DayCard, mode: DayMode = "today", short = false): string {
  switch (card.state) {
    case "empty":
      return "Rien de prévu";
    case "dropped":
      return DROP_LABEL[mode];
    case "moved":
      return `Mise à ${DAY_NAMES[dayOf(card.to)].toLowerCase()}`;
    case "running":
      return `Exercice ${card.at} sur ${card.of}`;
    case "planned": {
      const s = card.subject;
      return join([
        s.kind === "seance" && s.minutes !== undefined && `${s.minutes} min`,
        !short && s.kind === "seance" && s.exercises > 0 && plural(s.exercises, "exercice"),
        s.kind === "seance" ? s.kit : formatKit(s.activity ? ACTIVITY_EQUIPMENT[s.activity] : []),
        !short && card.replaces !== undefined && `à la place de ${card.replaces.title}`,
      ]);
    }
    case "done":
      return join([
        card.subject.kind === "activity" ? "Fait" : "Faite",
        card.minutes !== undefined && `${card.minutes} min`,
        card.done !== undefined &&
          card.of !== undefined &&
          (short ? doneOfShort(card.done, card.of) : doneOf(card.done, card.of)),
        !short && card.replaces !== undefined && `à la place de ${card.replaces.title}`,
      ]);
    case "stopped":
      if (short && card.resumeAt !== undefined)
        return join(["Arrêtée", `exercice ${card.resumeAt} sur ${card.of}`]);
      return join(["Arrêtée", `${card.minutes} min`, doneOf(card.done, card.of)]);
  }
}

/** Au-delà, un titre au palier Headline passe à la ligne à côté de la couverture (360 px). */
export const CARD_TITLE_HEADLINE_MAX = 11;

/** Palier du titre de la carte illustrée : Headline s'il tient sur une ligne, sinon Title. */
export function cardTitleTier(title: string): "headline" | "title" {
  return title.trim().length <= CARD_TITLE_HEADLINE_MAX ? "headline" : "title";
}
