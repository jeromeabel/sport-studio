import {
  crossCheckProgrammes,
  pendingSeances,
  proposedProgramme,
  startedWeeks,
  type ObjectifsState,
} from "../../domain/programme-proposition";
import {
  checkRefIssues,
  type ProgrammeProposition,
  type PropositionNote,
  type SeanceProposition,
} from "../../domain/proposition";
import type { Block, ProgrammeFrontmatter, ProgrammeTest } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import { fromWeekType, type WeekType } from "../../domain/week-type";
import type { StudioState } from "./api";
import { addDays } from "./programme";

/** Une idée du coach s'ouvre dans les mêmes éditeurs, sous une clé qui n'est jamais un nom de note. */
const PREFIX = "idee:";
export const ideaKey = (slug: string): string => PREFIX + slug;
export const isIdea = (key: string): boolean => key.startsWith(PREFIX);
export const ideaSlug = (key: string): string => key.slice(PREFIX.length);
export const propositionPath = (slug: string): string => `data/propositions/${slug}.md`;

/** Fiche d'un exercice, ouverte depuis la séance (ou l'idée) au centre. */
export const exerciseRoute = (key: string, exo: string) =>
  isIdea(key)
    ? { name: "studio-proposition-exercise", params: { slug: ideaSlug(key), exo } }
    : { name: "studio-seance-exercise", params: { slug: key, exo } };

/** Entrées des vraies notes : les listes de gauche ne montrent pas les idées ouvertes. */
export const notIdeas = <T>(entries: Record<string, T>): T[] =>
  Object.entries(entries).flatMap(([key, e]) => (isIdea(key) ? [] : [e]));

/** Proposition ouverte et lisible, d'après la clé d'une idée. */
export function openIdea(
  state: Pick<StudioState, "propositions"> | null,
  key: string,
): NonNullable<PropositionNote["proposition"]> | null {
  const p = state?.propositions.find((n) => n.slug === ideaSlug(key))?.proposition;
  return p?.status === "open" ? p : null;
}

/** Plus de 7 jours : le programme a pu changer depuis. */
export const isOld = (p: { date: string }, today: string): boolean => addDays(p.date, 7) < today;

/** Récentes d'abord, plus de 7 jours à part ; une note illisible reste en vue, en tête. */
export function groupIdeas<T extends { proposition: { date: string } | null }>(
  list: readonly T[],
  today: string,
): { recent: T[]; old: T[] } {
  const rank = (n: T): string => n.proposition?.date ?? "9999";
  const sorted = [...list].sort((a, b) => rank(b).localeCompare(rank(a)));
  const old = (n: T): boolean => !!n.proposition && isOld(n.proposition, today);
  return { recent: sorted.filter((n) => !old(n)), old: sorted.filter(old) };
}

/** Suite : seulement les semaines pas encore commencées, coupées dans la semaine type. */
export function suiteOf(
  plan: WeekType,
  fromWeek: number,
): { blocks: Block[]; tests?: ProgrammeTest[] } {
  const { blocks, tests } = fromWeekType(plan);
  const out: Block[] = [];
  let first = 1;
  for (const b of blocks) {
    const last = first + b.weeks - 1;
    if (first >= fromWeek) out.push(b);
    // Bloc à cheval : ses doses ont déjà changé, seuls les jours restent à écrire.
    else if (last >= fromWeek) out.push({ ...b, weeks: last - fromWeek + 1, changes: [] });
    first = last + 1;
  }
  const kept = tests?.filter((t) => t.week >= fromWeek);
  return { blocks: out, ...(kept?.length ? { tests: kept } : {}) };
}

/** Première semaine qu'une suite peut écrire ; 1 si le programme visé a disparu. */
export function suiteFrom(p: ProgrammeProposition, studio: Studio, today: string): number {
  const target = studio.programmes.find((g) => g.slug === p.programme);
  return target ? startedWeeks(target, today) + 1 : 1;
}

/** La proposition, avec le programme tel qu'il est à l'écran. */
export function withProgramme(
  p: ProgrammeProposition,
  fm: ProgrammeFrontmatter,
  plan: WeekType,
  fromWeek: number,
): ProgrammeProposition {
  if (p.complet) return { ...p, complet: fm };
  const cles = p.suite?.cles;
  return { ...p, suite: { ...suiteOf(plan, fromWeek), ...(cles && { cles }) } };
}

/** Le studio, avec les séances proposées que ce programme cite. */
export function withCited(
  p: ProgrammeProposition,
  notes: readonly PropositionNote[],
  studio: Studio,
): Studio {
  const extra = p.seances.flatMap((id) => {
    const s = notes.find((n) => n.slug === id)?.proposition;
    return s?.kind === "seance" &&
      s.status === "open" &&
      !studio.seances.some((x) => x.slug === s.slug)
      ? [{ ...s.seance, slug: s.slug, notes: "" }]
      : [];
  });
  return extra.length > 0 ? { ...studio, seances: [...studio.seances, ...extra] } : studio;
}

/** Ce qui empêche de prendre une séance : `step` = la rangée où « Remplacer » le règle. */
export type Blocker = { text: string; step?: string; idea?: string };

export function seanceBlockers(
  p: SeanceProposition,
  studio: Studio,
  missing: Record<string, readonly string[]>,
): Blocker[] {
  const steps = p.seance.phases.flatMap((x) => x.steps);
  return [
    ...Object.entries(missing).map(([step, items]) => ({
      step,
      text: `« ${steps.find((s) => s.id === step)?.label ?? step} » : il te manque ${items.join(", ")}.`,
    })),
    ...checkRefIssues(p, studio).map((i): Blocker => {
      const id = /^étape (\S+) :/.exec(i.message)?.[1];
      const step = steps.find((s) => s.id === id);
      if (!step) return { text: i.message };
      return { step: step.id, text: i.message.replace(`étape ${id} :`, `« ${step.label} » :`) };
    }),
  ];
}

export function programmeBlockers(
  slug: string,
  p: ProgrammeProposition,
  state: Pick<StudioState, "studio" | "propositions" | "objectifs">,
  today: string,
): Blocker[] {
  const pending = pendingSeances(p, state.propositions, state.studio);
  const notes = state.propositions.map((n) =>
    n.slug === slug ? { ...n, proposition: p, errors: [], blocking: [] } : n,
  );
  // Seuls les identifiants des objectifs servent au contrôle.
  const objectifs = (state.objectifs.length > 0 ? state.objectifs : null) as ObjectifsState;
  const checked = crossCheckProgrammes(notes, state.studio, objectifs, today).find(
    (n) => n.slug === slug,
  );
  const prefix = `${propositionPath(slug)} : `;
  return [
    ...pending.map((s): Blocker => {
      const name = `« ${s.title ?? s.proposition} »`;
      return s.state === "a-relire"
        ? { text: `Séance à regarder d'abord : ${name}.`, idea: s.proposition }
        : {
            text:
              s.state === "introuvable"
                ? `Séance citée introuvable : ${name}.`
                : `Séance refusée ou renommée : ${name}.`,
          };
    }),
    ...(checked?.blocking ?? []).map((e) => ({
      text: e.startsWith(prefix) ? e.slice(prefix.length) : e,
    })),
  ];
}

export { proposedProgramme };
