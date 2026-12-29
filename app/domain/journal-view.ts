import {
  isLive,
  type JournalEntry,
  type SeanceEntry,
  type SkipReason,
  type StepLog,
} from "./journal.ts";
import type { Bundle } from "./bundle.ts";
import type { SeanceType } from "./schema.ts";
import type { SeanceFact } from "./seance-facts.ts";
import { formatDose } from "./dose-view.ts";

/** Raison d'une étape passée ; aucune raison donnée → "" (« Passer » n'en demande plus). */
export function reasonText(reason: SkipReason | undefined, pain: number | undefined): string {
  if (reason === "pain") return pain !== undefined ? `douleur ${pain}/10` : "douleur";
  if (reason === "time") return "pas le temps";
  if (reason === "other") return "autre";
  return "";
}

export function stepText(step: StepLog): string {
  if (step.state === "skipped") {
    const why = reasonText(step.reason, step.pain);
    return why ? `passée : ${why}` : "passée";
  }
  const dose = step.done ? formatDose(step.done) : "";
  const n = step.redone;
  const redone = n === undefined ? "" : `${n} série${n > 1 ? "s" : ""} en plus`;
  return [dose, step.adjusted ? "ajusté" : "", redone].filter(Boolean).join(" · ");
}

/** Sous la ligne d'étape : « douleur N/10 » (nombre seul) et la note telle quelle. */
export function stepDetail(step: StepLog): string {
  const painSaid = step.state === "skipped" && step.reason === "pain";
  return [step.pain !== undefined && !painSaid && `douleur ${step.pain}/10`, step.note]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Entrées écrites depuis le dernier envoi (`last` : horodatage ISO, ou date seule des versions
 * d'avant ; le jour même compte alors comme à envoyer). Un effacement compte aussi, sauf si
 * l'ordinateur n'a jamais pu voir l'entrée.
 */
export function pendingExport(entries: JournalEntry[], last: string | null): number {
  if (last === null) return entries.filter(isLive).length;
  const stamp = (e: JournalEntry) =>
    e.updatedAt ?? ("startedAt" in e ? e.startedAt : undefined) ?? e.date;
  const neverSent = (e: JournalEntry) => !isLive(e) && "startedAt" in e && e.startedAt > last;
  return entries.filter((e) => stamp(e) > last && !neverSent(e)).length;
}

/** Récapitulatif d'une séance faite, en tuiles : durée, exercices faits, douleur. */
export function entryFacts(e: SeanceEntry): SeanceFact[] {
  const out: SeanceFact[] = [];
  if (e.durationSec > 0)
    out.push({
      id: "duree",
      value: `${Math.max(1, Math.round(e.durationSec / 60))} min`,
      label: "Durée",
    });
  if (e.steps.length > 0) {
    const done = e.steps.filter((s) => s.state === "done").length;
    out.push({
      id: "faits",
      value: done === e.steps.length ? String(done) : `${done} sur ${e.steps.length}`,
      label: done > 1 ? "Faits" : "Fait",
    });
  }
  if (e.pain !== undefined) out.push({ id: "douleur", value: `${e.pain}/10`, label: "Douleur" });
  return out;
}

export type EntryRow = { log: StepLog; image?: string; type?: SeanceType };
export type EntryPhase = { title: string; rows: EntryRow[] };

/**
 * Étapes d'une séance faite, groupées par phase comme sur la fiche. Une étape que la séance
 * actuelle n'a plus reste montrée, dans un groupe « Exercices ».
 */
export function entryPhases(e: SeanceEntry, bundle: Bundle | null): EntryPhase[] {
  const seance = bundle?.seances.find((s) => s.slug === e.seance);
  const out: EntryPhase[] = [];
  for (const log of e.steps) {
    const phase = seance?.phases.find((p) => p.steps.some((s) => s.id === log.id));
    const slug = phase?.steps.find((s) => s.id === log.id)?.slug;
    const exo = slug ? bundle?.exos.find((x) => x.slug === slug) : undefined;
    const image = exo?.postures[0]?.image;
    const row: EntryRow = { log, ...(image && { image }), ...(exo && { type: exo.type }) };
    const title = phase?.title ?? "Exercices";
    const last = out.at(-1);
    if (last?.title === title) last.rows.push(row);
    else out.push({ title, rows: [row] });
  }
  return out;
}
