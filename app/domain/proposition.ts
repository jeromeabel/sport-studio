import { z } from "zod";
import { ConseilAnchor, ConseilText } from "./conseil";
import { deepEqualDose } from "./dose-view";
import { NoteError, parseNote } from "./note";
import { Dose, SeanceFrontmatter, formatZodError } from "./schema";
import type { Studio } from "./studio";

export const ACTIONS = ["up", "hold", "down", "soignant"] as const;
export const DECISIONS = ["accepted", "modified", "refused", "seen"] as const;
export const OUTCOMES = ["applied", "obsolete", "blocked"] as const;
export type Action = (typeof ACTIONS)[number];
export type Decision = (typeof DECISIONS)[number];
export type Outcome = (typeof OUTCOMES)[number];

const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "format attendu : AAAA-MM-JJ");
const STATUS = z.enum(["open", "done"]);

export const PointItem = z
  .object({
    id: z.string().min(1),
    seance: z.string().min(1),
    step: z.string().min(1),
    action: z.enum(ACTIONS),
    from: Dose.optional(),
    to: Dose.optional(),
    why: z.string(),
    refs: z.array(z.string()).default([]),
    decision: z.enum(DECISIONS).optional(),
    final: Dose.optional(),
    outcome: z.enum(OUTCOMES).optional(),
    outcomeNote: z.string().optional(),
  })
  .strict();
export type PointItem = z.infer<typeof PointItem>;

/** Décisions permises : `up` / `down` se décident, `hold` / `soignant` se « voient » seulement. */
export function allowedDecisions(action: Action): readonly Decision[] {
  return action === "up" || action === "down" ? ["accepted", "modified", "refused"] : ["seen"];
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const SeanceProposition = z
  .object({
    kind: z.literal("seance"),
    date: ISO_DATE,
    status: STATUS,
    summary: z.string(),
    slug: z.string().regex(SLUG, "slug invalide (a-z, 0-9, -)"),
    seance: SeanceFrontmatter,
    sources: z
      .array(
        z
          .object({ step: z.string().optional(), text: z.string(), ref: z.string().optional() })
          .strict(),
      )
      .default([]),
  })
  .strict()
  .superRefine((p, ctx) => {
    const ids = new Set(p.seance.phases.flatMap((ph) => ph.steps.map((s) => s.id)));
    p.sources.forEach((s, i) => {
      if (s.step !== undefined && !ids.has(s.step)) {
        ctx.addIssue({
          code: "custom",
          message: `étape ${s.step} absente du brouillon`,
          path: ["sources", i, "step"],
        });
      }
    });
  });
export type SeanceProposition = z.infer<typeof SeanceProposition>;

export const PointProposition = z
  .object({
    kind: z.literal("point"),
    date: ISO_DATE,
    status: STATUS,
    summary: z.string(),
    programme: z.string().min(1),
    since: ISO_DATE,
    items: z.array(PointItem).min(1),
  })
  .strict()
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.items.forEach((it, i) => {
      const add = (field: string, message: string) =>
        ctx.addIssue({ code: "custom", message, path: ["items", i, field] });
      if (seen.has(it.id)) add("id", `identifiant d'item en double : ${it.id}`);
      seen.add(it.id);

      if (it.action === "up" || it.action === "down") {
        if (!it.to) add("to", "dose cible requise");
        else if (deepEqualDose(it.to, it.from)) add("to", "la dose cible doit différer de `from`");
      } else if (it.to) {
        add("to", `pas de dose cible pour l'action ${it.action}`);
      }

      if (it.decision && !allowedDecisions(it.action).includes(it.decision)) {
        add("decision", `décision « ${it.decision} » impossible pour l'action ${it.action}`);
      }
      if (it.decision === "modified" && !it.final) add("final", "dose finale requise");
      if (it.decision !== "modified" && it.final) {
        add("final", "dose finale seulement pour une décision modified");
      }
      if (it.outcome !== undefined || it.outcomeNote !== undefined) {
        if (it.decision !== "accepted" && it.decision !== "modified") {
          add("outcome", "résultat seulement sur un item accepted ou modified");
        } else if (p.status !== "done") {
          add("outcome", "résultat seulement sur une proposition traitée (done)");
        }
      }
      if (p.status === "done" && !it.decision) add("decision", "décision manquante");
    });
  });
export type PointProposition = z.infer<typeof PointProposition>;

export const CONSEIL_ACTIONS = ["add", "deactivate"] as const;
export type ConseilAction = (typeof CONSEIL_ACTIONS)[number];

/** Décisions permises : `add` s'accepte, se modifie ou se refuse ; `deactivate` s'accepte ou se refuse. */
export function allowedConseilDecisions(action: ConseilAction): readonly Decision[] {
  return action === "add" ? ["accepted", "modified", "refused"] : ["accepted", "refused"];
}

export const ConseilItem = z
  .object({
    id: z.string().min(1),
    action: z.enum(CONSEIL_ACTIONS).default("add"),
    anchor: ConseilAnchor.optional(),
    text: ConseilText.optional(),
    target: z.string().min(1).optional(),
    why: z.string(),
    refs: z.array(z.string()).default([]),
    decision: z.enum(["accepted", "modified", "refused"]).optional(),
    final: ConseilText.optional(),
    outcome: z.enum(OUTCOMES).optional(),
    outcomeNote: z.string().optional(),
  })
  .strict()
  .superRefine((it, ctx) => {
    const add = (field: string, message: string) =>
      ctx.addIssue({ code: "custom", message, path: [field] });
    if (it.action === "add") {
      if (!it.anchor) add("anchor", "ancre requise");
      if (it.text === undefined) add("text", "texte requis");
      if (it.target !== undefined) add("target", "pas de cible pour l'action add");
    } else {
      if (it.target === undefined) add("target", "cible requise");
      if (it.anchor) add("anchor", "pas d'ancre pour l'action deactivate");
      if (it.text !== undefined) add("text", "pas de texte pour l'action deactivate");
    }
    if (it.decision && !allowedConseilDecisions(it.action).includes(it.decision)) {
      add("decision", `décision « ${it.decision} » impossible pour l'action ${it.action}`);
    }
    if (it.decision === "modified" && it.final === undefined) add("final", "texte final requis");
    if (it.decision !== "modified" && it.final !== undefined) {
      add("final", "texte final seulement pour une décision modified");
    }
  });
export type ConseilItem = z.infer<typeof ConseilItem>;

export const ConseilProposition = z
  .object({
    kind: z.literal("conseil"),
    date: ISO_DATE,
    status: STATUS,
    summary: z.string(),
    items: z.array(ConseilItem).min(1),
  })
  .strict()
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.items.forEach((it, i) => {
      const add = (field: string, message: string) =>
        ctx.addIssue({ code: "custom", message, path: ["items", i, field] });
      if (seen.has(it.id)) add("id", `identifiant d'item en double : ${it.id}`);
      seen.add(it.id);
      if (it.outcome !== undefined || it.outcomeNote !== undefined) {
        if (it.decision !== "accepted" && it.decision !== "modified") {
          add("outcome", "résultat seulement sur un item accepted ou modified");
        } else if (p.status !== "done") {
          add("outcome", "résultat seulement sur une proposition traitée (done)");
        }
      }
      if (p.status === "done" && !it.decision) add("decision", "décision manquante");
    });
  });
export type ConseilProposition = z.infer<typeof ConseilProposition>;

export const Proposition = z.discriminatedUnion("kind", [
  SeanceProposition,
  PointProposition,
  ConseilProposition,
]);
export type Proposition = z.infer<typeof Proposition>;

export type PropositionNote = {
  path: string;
  slug: string;
  text: string;
  body: string;
  proposition: Proposition | null;
  /** Toutes les erreurs (schéma, références) ; `coach:check` et la compilation les rapportent. */
  errors: string[];
  /** Sous-ensemble de `errors` qui interdit toute écriture (schéma, note) : les erreurs d'item n'y sont pas. */
  blocking: string[];
};

const PRUDENCE = "seule action permise : voir avec le soignant";

export type RefIssue = { message: string; item?: string };

/** Contrôles qui croisent la proposition avec le studio (hors schéma) ; `item` = erreur propre à une ligne. */
export function checkRefIssues(p: Proposition, studio: Studio): RefIssue[] {
  const errors: RefIssue[] = [];
  if (p.kind === "seance") {
    const known = new Set(studio.exercises.map((e) => e.slug));
    for (const ph of p.seance.phases) {
      for (const st of ph.steps) {
        if (st.slug !== undefined && !known.has(st.slug)) {
          errors.push({ message: `étape ${st.id} : exercice « ${st.slug} » introuvable` });
        }
      }
    }
    return errors;
  }
  if (p.kind === "conseil") return conseilRefIssues(p, studio);
  if (!studio.programmes.some((g) => g.slug === p.programme)) {
    errors.push({ message: `programme « ${p.programme} » introuvable` });
  }
  for (const it of p.items) {
    const seance = studio.seances.find((s) => s.slug === it.seance);
    const step = seance?.phases.flatMap((ph) => ph.steps).find((s) => s.id === it.step);
    if (!step) {
      errors.push({
        message: `item ${it.id} : étape ${it.seance}/${it.step} introuvable`,
        item: it.id,
      });
    } else if ((it.action === "up" || it.action === "down") && step.status) {
      const state = step.status === "caution" ? "en prudence" : "en pause";
      errors.push({ message: `item ${it.id} : étape ${state} — ${PRUDENCE}`, item: it.id });
    }
  }
  return errors;
}

/** Séance et étape `paused` / `caution` qui portent l'exercice, s'il y en a une. */
export function flaggedStep(studio: Studio, exercice: string) {
  for (const s of studio.seances) {
    for (const ph of s.phases) {
      const step = ph.steps.find((st) => st.slug === exercice && st.status !== undefined);
      if (step) return { seance: s.slug, status: step.status! };
    }
  }
  return undefined;
}

function conseilRefIssues(p: ConseilProposition, studio: Studio): RefIssue[] {
  const errors: RefIssue[] = [];
  for (const it of p.items) {
    const push = (message: string) =>
      errors.push({ message: `item ${it.id} : ${message}`, item: it.id });
    if (it.action === "add" && it.anchor) {
      if ("exercice" in it.anchor) {
        const exo = it.anchor.exercice;
        const flagged = flaggedStep(studio, exo);
        if (!studio.exercises.some((e) => e.slug === exo)) push(`exercice « ${exo} » introuvable`);
        else if (flagged) {
          const state = flagged.status === "caution" ? "en prudence" : "en pause";
          push(`exercice « ${exo} » ${state} dans ${flagged.seance} — ${PRUDENCE}`);
        }
      } else {
        const seance = it.anchor.seance;
        if (!studio.seances.some((s) => s.slug === seance))
          push(`séance « ${seance} » introuvable`);
      }
    } else if (it.action === "deactivate" && it.target !== undefined) {
      const target = studio.conseils.find((c) => c.slug === it.target);
      if (!target) push(`conseil « ${it.target} » introuvable`);
      else if (target.source !== "coach") push("seuls les conseils du coach");
      else if (!target.active) push(`conseil « ${it.target} » déjà inactif`);
    }
  }
  return errors;
}

/** Une ligne par problème. */
export const checkRefs = (p: Proposition, studio: Studio): string[] =>
  checkRefIssues(p, studio).map((i) => i.message);

export function parsePropositionNote(path: string, text: string, studio: Studio): PropositionNote {
  const slug = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");
  const base = { path, slug, text, body: "", proposition: null as Proposition | null };
  const fail = (errors: string[]) => ({ errors, blocking: errors });
  try {
    const { data, body } = parseNote(text);
    const r = Proposition.safeParse(data);
    if (!r.success) return { ...base, body, ...fail(formatZodError(path, r.error)) };
    const issues = checkRefIssues(r.data, studio);
    const errors = issues.map((i) => `${path} : ${i.message}`);
    const blocking = issues
      .filter((i) => i.item === undefined)
      .map((i) => `${path} : ${i.message}`);
    return { ...base, body, proposition: r.data, errors, blocking };
  } catch (e) {
    if (e instanceof NoteError) return { ...base, ...fail([`${path} : ${e.message}`]) };
    throw e;
  }
}

type Decided<T = PointProposition> = { ok: true; value: T } | { ok: false; error: string };

/** Enregistre (ou remplace) la décision d'un item ; `final` seulement pour `modified`. */
export function decideItem(
  p: PointProposition,
  id: string,
  decision: Decision,
  final?: Dose,
): Decided {
  if (p.status === "done") return { ok: false, error: "proposition déjà traitée" };
  const item = p.items.find((it) => it.id === id);
  if (!item) return { ok: false, error: `item ${id} introuvable` };
  if (!allowedDecisions(item.action).includes(decision)) {
    return { ok: false, error: `décision « ${decision} » impossible pour l'action ${item.action}` };
  }
  if (decision === "modified" && !final) return { ok: false, error: "dose finale requise" };
  const next: PointItem = { ...item, decision };
  if (decision === "modified") next.final = final;
  else delete next.final;
  return {
    ok: true,
    value: { ...p, items: p.items.map((it) => (it.id === id ? next : it)) },
  };
}

/** Enregistre (ou remplace) la décision d'un item de conseil ; `final` seulement pour `modified`. */
export function decideConseilItem(
  p: ConseilProposition,
  id: string,
  decision: Decision,
  final?: string,
): Decided<ConseilProposition> {
  if (p.status === "done") return { ok: false, error: "proposition déjà traitée" };
  const item = p.items.find((it) => it.id === id);
  if (!item) return { ok: false, error: `item ${id} introuvable` };
  if (decision === "seen" || !allowedConseilDecisions(item.action).includes(decision)) {
    return { ok: false, error: `décision « ${decision} » impossible pour l'action ${item.action}` };
  }
  const next: ConseilItem = { ...item, decision };
  if (decision === "modified") {
    if (final === undefined) return { ok: false, error: "texte final requis" };
    if (!ConseilText.safeParse(final).success) {
      return { ok: false, error: "texte final : une seule ligne, 120 caractères au plus" };
    }
    next.final = final;
  } else delete next.final;
  return {
    ok: true,
    value: { ...p, items: p.items.map((it) => (it.id === id ? next : it)) },
  };
}

type Progress = { decided: number; total: number; canApply: boolean; canClose: boolean };

export const pointProgress = (p: PointProposition): Progress => progress(p);
export const conseilProgress = (p: ConseilProposition): Progress => progress(p);

function progress(p: { status: "open" | "done"; items: { decision?: Decision }[] }): Progress {
  const total = p.items.length;
  const decided = p.items.filter((it) => it.decision).length;
  const all = p.status === "open" && decided === total;
  const hasChange = p.items.some((it) => it.decision === "accepted" || it.decision === "modified");
  return { decided, total, canApply: all && hasChange, canClose: all };
}
