import { bilansOn, hasTests } from "./bilan-days.ts";
import type { Bundle } from "./bundle.ts";
import { markRemoved } from "./gestures.ts";
import type { JournalEntry, ReleveEntry, Sides } from "./journal.ts";
import type { PlanStep, PlayerEvent, PlayerState, TestState } from "./player.ts";
import {
  isOldMeasure,
  isValidValue,
  releveAt,
  releveEntry,
  reperePart,
  relevesOf,
  valueText,
  type Repere,
  type ReperePart,
} from "./reperes.ts";

type StepLike = { id: string; label: string; repere?: string };
type SeanceLike = { phases: { steps: StepLike[] }[] };

export const isBilan = hasTests;

/** Erreurs d'une séance qui vise des tests (bilan) ; vide pour une séance ordinaire. */
export function bilanIssues(
  seance: SeanceLike,
  reperes: ReadonlyMap<string, { status?: "paused" }>,
): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  let warmedUp = false;
  for (const step of seance.phases.flatMap((p) => p.steps)) {
    if (step.repere === undefined) {
      warmedUp = true;
      continue;
    }
    const at = `étape ${step.id} (${step.label})`;
    const test = reperes.get(step.repere);
    if (!test) issues.push(`${at} : test « ${step.repere} » introuvable`);
    else if (test.status === "paused") issues.push(`${at} : test « ${step.repere} » en pause`);
    if (seen.has(step.repere)) {
      issues.push(`${at} : test « ${step.repere} » cité deux fois dans la séance`);
    }
    seen.add(step.repere);
    if (!warmedUp)
      issues.push(`${at} : test avant tout échauffement (une étape ordinaire d'abord)`);
  }
  return issues;
}

/** Erreurs des tests prévus par un programme : test inconnu ou en pause. */
export function programmeTestIssues(
  tests: readonly { week: number; repere: string }[] | undefined,
  reperes: ReadonlyMap<string, { status?: "paused" }>,
): string[] {
  return (tests ?? []).flatMap((t, i) => {
    const at = `tests.${i} (semaine ${t.week}) : test « ${t.repere} »`;
    const test = reperes.get(t.repere);
    if (!test) return [`${at} introuvable`];
    return test.status === "paused" ? [`${at} en pause`] : [];
  });
}

/** Rang d'un test parmi les tests du plan (« 2 / 12 ») ; `null` hors étape de test. */
export function testPosition(
  plan: readonly PlanStep[],
  stepIndex: number,
): { n: number; total: number } | null {
  if (!plan[stepIndex]?.repere) return null;
  const tests = plan.filter((p) => p.repere);
  return { n: plan.slice(0, stepIndex + 1).filter((p) => p.repere).length, total: tests.length };
}

/**
 * « Valider » (valeur) ou « Passer » (`null`) sur l'étape de test en cours : l'événement du
 * lecteur et le relevé à écrire avec lui. Passer après une valeur validée dans ce bilan rétablit
 * le relevé d'avant le bilan (ou efface le nôtre) ; sinon passer n'écrit rien, un résultat noté
 * plus tôt reste tel quel. `date` : jour de la séance en cours.
 */
export function answerTest(a: {
  step: PlanStep;
  state: PlayerState;
  entries: readonly JournalEntry[];
  date: string;
  value: number | null;
  amount?: number;
  sides?: Sides;
  /** Bilan de départ : « Passer » est noté (`mode: "passe"`), pas laissé sans relevé. */
  depart?: boolean;
  now: number;
}): { event: PlayerEvent; write: ReleveEntry | null } {
  const { step, value, date } = a;
  const id = step.step.id;
  const repere = step.repere;
  const at = new Date(a.now).toISOString();
  const answered = a.state.tests?.[id];
  const current = repere ? releveAt(a.entries, repere.slug, date) : undefined;
  const before = answered ? answered.before : (current ?? null);
  const event: PlayerEvent = {
    type: "test",
    now: a.now,
    id,
    before,
    value,
    ...(a.amount !== undefined && { amount: a.amount }),
    ...(a.sides && { sides: a.sides }),
  };
  if (!repere) return { event, write: null };
  if (value !== null) {
    const write = releveEntry({
      repere,
      date,
      value,
      ...(a.amount !== undefined && { amount: a.amount }),
      ...(a.sides && { sides: a.sides }),
      ...(current?.note !== undefined && { note: current.note }),
      now: at,
    });
    return { event, write };
  }
  if (a.depart) {
    // La note d'un relevé du jour reste, comme pour une valeur validée.
    const write = releveEntry({
      repere,
      date,
      value: 0,
      mode: "passe",
      ...(current?.note !== undefined && { note: current.note }),
      now: at,
    });
    return { event, write };
  }
  if (answered === undefined || answered.value === null) return { event, write: null };
  if (before) return { event, write: { ...before, updatedAt: at } };
  const ours = current ?? releveEntry({ repere, date, value: answered.value, now: at });
  return { event, write: markRemoved(ours, at) };
}

const PART_LABEL: Record<ReperePart, string> = {
  force: "Force",
  geste: "Geste",
  souplesse: "Souplesse",
  mesure: "Mesure",
};

/** En-tête d'un écran de test : « Bilan · Force ». */
export const bilanWhere = (r: Repere): string => `Bilan · ${PART_LABEL[reperePart(r)]}`;

/**
 * Forme des choix d'un test : `pair` deux paliers à deux images (deux grandes images), `ladder`
 * échelle des versions (au moins une image), `list` marches en lettres, `number` saisie d'une mesure.
 */
export function choiceMode(
  r: Pick<Repere, "kind" | "paliers" | "images">,
): "pair" | "ladder" | "list" | "number" {
  if (r.kind !== "palier") return "number";
  const images = r.images ?? [];
  if (r.paliers.length === 2 && images.length === 2 && images.every((i) => i !== null))
    return "pair";
  return images.some((i) => i !== null) ? "ladder" : "list";
}

/** « Valider » actif : un choix fait, « Pas encore » (0) compris pour un palier. */
export const canValidate = (r: Repere, value: number | null): boolean =>
  value !== null && ((r.kind === "palier" && value === 0) || isValidValue(r, value));

export interface BilanResult {
  changed: { slug: string; label: string; from: string; to: string }[];
  first: { slug: string; label: string; to: string }[];
  same: { slug: string; label: string; to: string }[];
  skipped: { slug: string; label: string }[];
}

/**
 * Fin d'un bilan, test par test dans l'ordre du plan. Référence : dernier relevé vivant d'un jour
 * antérieur à `date` ; une ancienne mesure ne se compare pas (première fois). Un test jamais
 * atteint (bilan arrêté) n'apparaît nulle part.
 */
export function bilanResult(a: {
  plan: readonly PlanStep[];
  tests: Record<string, TestState>;
  entries: readonly JournalEntry[];
  date: string;
}): BilanResult {
  const out: BilanResult = { changed: [], first: [], same: [], skipped: [] };
  for (const p of a.plan) {
    const repere = p.repere;
    const answered = a.tests[p.step.id];
    if (!repere || !answered) continue;
    const { slug, label } = repere;
    if (answered.value === null) {
      out.skipped.push({ slug, label });
      continue;
    }
    const ref = relevesOf(a.entries, slug)
      .filter((e) => !e.removed && e.date < a.date)
      .at(-1);
    const to = valueText(repere, answered.value);
    // Une référence déclarée ou passée n'est pas un test : pas de comparaison (lot 18).
    if (!ref || ref.mode !== undefined || isOldMeasure(repere, ref))
      out.first.push({ slug, label, to });
    else if (ref.value === answered.value) out.same.push({ slug, label, to });
    else out.changed.push({ slug, label, from: valueText(repere, ref.value), to });
  }
  return out;
}

const DAY_MS = 86_400_000;
const addDays = (date: string, n: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

type NextBilan = {
  date: string;
  seance: string;
  title: string;
  tests: number;
  minutes: number | null;
};

/**
 * Prochain bilan du programme actif, par les éléments effectifs des jours (décalages, retraits
 * compris) ; aujourd'hui compte tant qu'il n'est pas fait. `null` sans bilan à venir.
 */
export function nextBilan(a: {
  bundle: Bundle | null;
  entries: readonly JournalEntry[];
  today: string;
}): NextBilan | null {
  const programme = a.bundle?.programme;
  if (!a.bundle || !programme) return null;
  const last = addDays(programme.start, programme.weeks * 7 - 1);
  for (let date = a.today; date <= last; date = addDays(date, 1)) {
    const slug = bilansOn({ bundle: a.bundle, entries: a.entries, date }, true)[0];
    if (slug === undefined) continue;
    const seance = a.bundle.seances.find((s) => s.slug === slug)!;
    return {
      date,
      seance: slug,
      title: seance.title,
      tests: seance.phases.flatMap((p) => p.steps).filter((s) => s.repere !== undefined).length,
      minutes: seance.minutes ?? null,
    };
  }
  return null;
}
