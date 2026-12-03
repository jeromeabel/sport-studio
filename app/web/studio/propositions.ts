import { formatDose } from "../../domain/dose-view";
import type { Action, Outcome, PointItem, PropositionNote } from "../../domain/proposition";
import type { Seance } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import type { JournalRef } from "../../node/propositions";

export const ACTION_LABELS: Record<Action, string> = {
  up: "Monter",
  hold: "Tenir",
  down: "Redescendre",
  soignant: "Voir avec le soignant",
};

export const KIND_LABELS = {
  seance: "séance",
  point: "point",
  conseil: "conseil",
  programme: "programme",
} as const;

export const OUTCOME_LABELS: Record<Outcome, string> = {
  applied: "appliqué",
  obsolete: "obsolète",
  blocked: "bloqué",
};

/** `AAAA-MM-JJ` → `JJ/MM`. */
export const shortDate = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const status = (p: PropositionNote): string => p.proposition?.status ?? "open";
const date = (p: PropositionNote): string => p.proposition?.date ?? "";

/** Ouvertes d'abord, puis les plus récentes (slug décroissant) en premier. */
export function sortPropositions(ps: PropositionNote[]): PropositionNote[] {
  return [...ps].sort((a, b) => {
    const open = Number(status(b) === "open") - Number(status(a) === "open");
    return open !== 0 ? open : b.slug.localeCompare(a.slug);
  });
}

/** Ouvertes (une note illisible compte comme ouverte : elle attend une correction) / traitées. */
export function splitPropositions(ps: PropositionNote[]): {
  open: PropositionNote[];
  done: PropositionNote[];
} {
  const sorted = sortPropositions(ps);
  return {
    open: sorted.filter((p) => status(p) === "open"),
    done: sorted.filter((p) => status(p) !== "open"),
  };
}

/** Propositions ouvertes et utilisables (une erreur d'item n'empêche pas de les ouvrir). */
export const openCount = (ps: PropositionNote[]): number =>
  ps.filter((p) => p.proposition?.status === "open" && p.blocking.length === 0).length;

/** Entrée de journal citée en texte (`02/12 · Renfo`) ; id introuvable : l'id brut. */
export function refText(ref: string, journal: JournalRef[], seances: Seance[]): string {
  const entry = journal.find((j) => j.id === ref);
  if (!entry) return ref;
  const name =
    entry.seance === null
      ? entry.label
      : (seances.find((s) => s.slug === entry.seance)?.title ?? entry.seance);
  return `${shortDate(entry.date)} · ${name}`;
}

export type ItemView = {
  stepLabel: string;
  seanceTitle: string;
  action: string;
  from: string;
  to: string | null;
  refs: string[];
};

export function itemView(item: PointItem, studio: Studio, journal: JournalRef[]): ItemView {
  const seance = studio.seances.find((s) => s.slug === item.seance);
  const step = seance?.phases.flatMap((ph) => ph.steps).find((s) => s.id === item.step);
  const upDown = item.action === "up" || item.action === "down";
  return {
    stepLabel: step?.label ?? item.step,
    seanceTitle: seance?.title ?? item.seance,
    action: ACTION_LABELS[item.action],
    from: item.from ? formatDose(item.from) : "",
    to: upDown && item.to ? formatDose(item.to) : null,
    refs: item.refs.map((r) => refText(r, journal, studio.seances)),
  };
}

export const propositionDate = (p: PropositionNote): string => (date(p) ? shortDate(date(p)) : "");

/** Erreurs de référence propres à un item (`<chemin> : item <id> : …`), sans le préfixe. */
export function itemErrorsFor(errors: string[], id: string): string[] {
  const marker = ` : item ${id} : `;
  return errors.filter((e) => e.includes(marker)).map((e) => e.slice(e.indexOf(marker) + 3));
}
