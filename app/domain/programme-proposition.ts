import { meantUntil } from "./meant.ts";
import { programmeKeyIssues, programmeTestIssues } from "./bilan.ts";
import { DAY_NAMES } from "./home.ts";
import type { Objectif } from "./profil.ts";
import { withTotalWeeks } from "./programme-edit.ts";
import {
  PRUDENCE,
  type ProgrammeProposition,
  type PropositionNote,
  type SeanceProposition,
} from "./proposition.ts";
import { checkProgramme, checkSeance } from "./rules.ts";
import {
  DAYS,
  type Block,
  ProgrammeFrontmatter,
  type ProgrammeTest,
  type Seance,
} from "./schema.ts";
import type { Studio } from "./studio.ts";

/** Objectifs du profil : liste, `null` si la note est absente, `"invalides"` si elle ne passe pas. */
export type ObjectifsState = Objectif[] | null | "invalides";

export type PendingSeance = {
  proposition: string;
  slug: string | null;
  title: string | null;
  state: "a-relire" | "refusee-ou-renommee" | "introuvable";
};

const seanceProposition = (
  notes: PropositionNote[],
  id: string,
): { note: PropositionNote | undefined; seance: SeanceProposition | null } => {
  const note = notes.find((n) => n.slug === id);
  const p = note?.proposition;
  return { note, seance: p?.kind === "seance" ? p : null };
};

/** Séances citées pas encore au studio : à relire, refusées (ou renommées), ou introuvables. */
export function pendingSeances(
  p: ProgrammeProposition,
  notes: PropositionNote[],
  studio: Studio,
): PendingSeance[] {
  return p.seances.flatMap((id): PendingSeance[] => {
    const { seance } = seanceProposition(notes, id);
    if (!seance) return [{ proposition: id, slug: null, title: null, state: "introuvable" }];
    if (studio.seances.some((s) => s.slug === seance.slug)) return [];
    return [
      {
        proposition: id,
        slug: seance.slug,
        title: seance.seance.title,
        state: seance.status === "open" ? "a-relire" : "refusee-ou-renommee",
      },
    ];
  });
}

const DAY_MS = 86_400_000;
const utc = (iso: string): number => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};

/** Semaines commencées (semaine en cours comprise) : 0 avant `start`, au plus `weeks`. */
export function startedWeeks(p: { start: string; weeks: number }, today: string): number {
  if (today < p.start) return 0;
  const current = Math.floor((utc(today) - utc(p.start)) / DAY_MS / 7) + 1;
  return Math.min(current, p.weeks);
}

export type SuiteResult =
  | { ok: true; programme: ProgrammeFrontmatter; kept: number; fromWeek: number }
  | { ok: false; reason: string };

/** Garde les semaines commencées (bloc en cours coupé après la semaine en cours), puis `blocks`. */
export function applySuite(
  p: ProgrammeFrontmatter,
  blocks: Block[],
  today: string,
  tests: ProgrammeTest[] = [],
  cles?: string[],
): SuiteResult {
  const started = startedWeeks(p, today);
  const total = blocks.reduce((sum, b) => sum + b.weeks, 0) + started;
  for (const t of tests) {
    if (t.week <= started) {
      return { ok: false, reason: `test de la semaine ${t.week} : semaine déjà commencée` };
    }
    if (t.week > total) {
      return { ok: false, reason: `test de la semaine ${t.week} : après la fin du programme` };
    }
  }
  if (started === 0 && (blocks[0]?.changes.length ?? 0) > 0) {
    return {
      ok: false,
      reason: "programme pas commencé : le premier bloc ne peut pas avoir de changes",
    };
  }
  const kept: Block[] = [];
  let covered = 0;
  for (const block of p.blocks) {
    if (covered >= started) break;
    const weeks = Math.min(block.weeks, started - covered);
    kept.push({ ...block, weeks });
    covered += weeks;
  }
  const keys = cles ?? p.cles;
  return {
    ok: true,
    programme: withTotalWeeks({
      ...p,
      blocks: [...kept, ...blocks],
      tests: [...(p.tests ?? []).filter((t) => t.week <= started), ...tests],
      ...(keys ? { cles: keys } : {}),
      ...(p.voulu && { voulu: meantUntil(p.voulu, started) }),
    }),
    kept: kept.length,
    fromWeek: started + 1,
  };
}

/** Programme tel qu'il serait écrit à l'acceptation. */
export function proposedProgramme(
  p: ProgrammeProposition,
  studio: Studio,
  today: string,
): SuiteResult {
  if (p.complet) return { ok: true, programme: p.complet, kept: 0, fromWeek: 1 };
  const target = studio.programmes.find((g) => g.slug === p.programme);
  if (!target) return { ok: false, reason: `programme « ${p.programme} » introuvable` };
  return applySuite(target, p.suite?.blocks ?? [], today, p.suite?.tests, p.suite?.cles);
}

const itemKeys = (block: Block): Set<string> =>
  new Set(
    DAYS.flatMap((day) =>
      (block.days[day]?.items ?? []).map((i) => ("seance" in i ? i.seance : i.activity)),
    ),
  );

function repartitionErrors(
  p: ProgrammeProposition,
  blocks: Block[],
  objectifs: ObjectifsState,
): string[] {
  const out: string[] = [];
  if (objectifs === null) {
    out.push("objectifs absents : écrire data/profil/objectifs.md d'abord");
  } else if (objectifs === "invalides") {
    out.push("objectifs invalides : corriger data/profil/objectifs.md");
  } else {
    const spread = new Set(p.repartition.map((r) => r.objectif));
    const known = new Set(objectifs.map((o) => o.id));
    for (const o of objectifs) {
      if (!spread.has(o.id)) out.push(`répartition : objectif « ${o.id} » absent`);
    }
    for (const r of p.repartition) {
      if (!known.has(r.objectif)) out.push(`répartition : objectif « ${r.objectif} » inconnu`);
    }
  }
  const keys = blocks.map(itemKeys);
  for (const r of p.repartition) {
    for (const x of r.ou) {
      if (!keys.some((k) => k.has(x))) out.push(`répartition : « ${x} » absent de la semaine type`);
    }
  }
  keys.forEach((k, bi) => {
    for (const r of p.repartition) {
      if (!r.ou.some((x) => k.has(x))) {
        out.push(`bloc ${bi + 1} : objectif « ${r.objectif} » non travaillé`);
      }
    }
  });
  return out;
}

/** Erreurs croisées d'une proposition de programme (sans préfixe de chemin). */
function programmeErrors(
  p: ProgrammeProposition,
  notes: PropositionNote[],
  studio: Studio,
  today: string,
): string[] {
  const blocks = p.complet?.blocks ?? p.suite?.blocks ?? [];
  const out: string[] = [];

  const cited: SeanceProposition[] = [];
  for (const id of p.seances) {
    const { note, seance } = seanceProposition(notes, id);
    if (!note) out.push(`séance citée « ${id} » : proposition introuvable`);
    else if (!seance) out.push(`séance citée « ${id} » : pas une proposition de séance`);
    else cited.push(seance);
  }
  const available: Seance[] = [
    ...studio.seances,
    ...cited
      .filter((c) => !studio.seances.some((s) => s.slug === c.slug))
      .map((c) => ({ ...c.seance, slug: c.slug, notes: "" })),
  ];

  blocks.forEach((block, bi) => {
    const k = bi + 1;
    for (const day of DAYS) {
      for (const item of block.days[day]?.items ?? []) {
        if ("seance" in item && !available.some((s) => s.slug === item.seance)) {
          out.push(
            `jour ${DAY_NAMES[day].toLowerCase()} du bloc ${k} : séance « ${item.seance} » introuvable`,
          );
        }
      }
    }
    for (const c of block.changes) {
      const seance = available.find((s) => s.slug === c.seance);
      const step = seance?.phases.flatMap((ph) => ph.steps).find((st) => st.id === c.step);
      if (!step) {
        out.push(`bloc ${k} : étape ${c.seance}/${c.step} introuvable`);
      } else if (step.status) {
        const state = step.status === "caution" ? "en prudence" : "en pause";
        out.push(`bloc ${k} : étape ${c.seance}/${c.step} ${state} — ${PRUDENCE}`);
      }
    }
  });

  const testMap = new Map((studio.reperes ?? []).map((r) => [r.slug, r]));
  out.push(...programmeTestIssues(p.complet?.tests ?? p.suite?.tests, testMap));
  out.push(...programmeKeyIssues(p.complet?.cles ?? p.suite?.cles, testMap));

  if (p.complet) {
    if (studio.programmes.some((g) => g.slug === p.programme)) {
      out.push(`programme « ${p.programme} » existe déjà`);
    }
    if (p.complet.start < today) {
      out.push(`début passé (${p.complet.start}) : choisir un lundi à venir`);
    }
  } else {
    const r = proposedProgramme(p, studio, today);
    if (!r.ok) out.push(r.reason);
    else {
      // Mêmes limites de tests que l'acceptation (schéma du programme fusionné).
      const merged = ProgrammeFrontmatter.safeParse(r.programme);
      if (!merged.success) {
        for (const i of merged.error.issues) {
          if (i.path[0] === "tests") out.push(`tests.${i.path.slice(1).join(".")} : ${i.message}`);
        }
      }
    }
  }

  // Règles sur les blocs proposés seulement : les blocs gardés ne sont pas l'objet de la proposition.
  const proposed: ProgrammeFrontmatter = {
    name: "",
    start: p.complet?.start ?? today,
    weeks: blocks.reduce((sum, b) => sum + b.weeks, 0),
    goal: "",
    rules: [],
    blocks,
  };
  out.push(...checkProgramme(proposed, available, studio.exercises).map((w) => w.text));
  // Une séance déjà au studio est contrôlée par le studio, plus par la proposition.
  for (const c of cited) {
    if (studio.seances.some((s) => s.slug === c.slug)) continue;
    out.push(...checkSeance(c.seance, studio.exercises).map((w) => w.text));
  }
  return [...new Set(out)];
}

/**
 * Ajoute aux propositions de programme ouvertes leurs erreurs croisées. Celles de la répartition
 * (où chaque objectif est travaillé) sont dites à `coach:check` mais ne bloquent pas : c'est la
 * raison du coach, et l'utilisateur peut retirer une séance sans avoir à la récrire.
 */
export function crossCheckProgrammes(
  notes: PropositionNote[],
  studio: Studio,
  objectifs: ObjectifsState,
  today: string,
): PropositionNote[] {
  return notes.map((note) => {
    const p = note.proposition;
    if (p?.kind !== "programme" || p.status !== "open") return note;
    const at = (e: string) => `${note.path} : ${e}`;
    const blocks = p.complet?.blocks ?? p.suite?.blocks ?? [];
    const spread = repartitionErrors(p, blocks, objectifs).map(at);
    const extra = programmeErrors(p, notes, studio, today).map(at);
    if (spread.length + extra.length === 0) return note;
    return {
      ...note,
      errors: [...note.errors, ...spread, ...extra],
      blocking: [...note.blocking, ...extra],
    };
  });
}
