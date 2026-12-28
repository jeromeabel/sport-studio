import { mkdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { pickActiveProgramme, resolveSchedule, type ResolvedWeek } from "../domain/programme.ts";
import type { Programme, Seance } from "../domain/schema.ts";
import { checkStudio, type StudioFiles } from "../domain/studio.ts";
import { localDate } from "./compile-disk.ts";
import { loadEndroits } from "./endroits.ts";
import { FICHE_PATH } from "../domain/fiche.ts";
import { loadStudioFiles } from "./load.ts";
import { sha256 } from "./studio-state.ts";
import { writeFileAtomic } from "./write.ts";

/** Ce que le téléphone a reçu au dernier envoi, juste assez pour compter ce qui a changé depuis. */
export type SentState = {
  at: string;
  /** Note ou image → empreinte. Des programmes, seul celui qui part y est, sans ses semaines. */
  hashes: Record<string, string>;
  programme: { slug: string; weeks: ResolvedWeek[] } | null;
};

export const SENT_PATH = "data/build/envoye.json";
const PROGRAMMES = "data/programmes/";

/** Le reste du plan qui part : ni ses semaines (comptées à part), ni `objectifs`, `voulu`, texte. */
const planHash = (p: Programme): string =>
  sha256(JSON.stringify([p.name, p.start, p.goal, p.rules, p.tests ?? [], p.cles ?? []]));

/** Semaines du plan, doses réduites à ce qu'il change : une dose de séance se compte à sa note. */
function planWeeks(p: Programme, seances: Seance[]): ResolvedWeek[] {
  const base = new Map(
    seances.flatMap((s) =>
      s.phases.flatMap((ph) =>
        ph.steps.map((st) => [`${s.slug}/${st.id}`, JSON.stringify(st.dose)] as const),
      ),
    ),
  );
  return resolveSchedule(p, seances).weeks.map((w) => ({
    ...w,
    doses: Object.fromEntries(
      Object.entries(w.doses).map(([seance, steps]) => [
        seance,
        Object.fromEntries(
          Object.entries(steps).filter(
            ([step, dose]) => JSON.stringify(dose) !== base.get(`${seance}/${step}`),
          ),
        ),
      ]),
    ),
  }));
}

/** L'état d'aujourd'hui, à garder tel quel si l'envoi réussit. */
export async function sentState(root: string, now: Date, files?: StudioFiles): Promise<SentState> {
  const { notes, images } = files ?? (await loadStudioFiles(root));
  const { studio } = checkStudio({ notes, images });
  const active = pickActiveProgramme(studio.programmes, localDate(now));
  const hashes: SentState["hashes"] = {};
  for (const n of notes) if (!n.path.startsWith(PROGRAMMES)) hashes[n.path] = sha256(n.text);
  for (const path of images) {
    // Retirée entre la liste et la lecture : comme absente.
    const size = await stat(join(root, path)).then(
      (s) => s.size,
      () => null,
    );
    if (size !== null) hashes[path] = String(size);
  }
  // De la fiche, seul ce qui part compte.
  const { endroits } = await loadEndroits(root);
  if (endroits.length > 0) hashes[FICHE_PATH] = sha256(JSON.stringify(endroits));
  if (active) hashes[`${PROGRAMMES}${active.slug}.md`] = planHash(active);
  return {
    at: now.toISOString(),
    hashes,
    programme: active && { slug: active.slug, weeks: planWeeks(active, studio.seances) },
  };
}

export async function writeSent(root: string, state: SentState): Promise<void> {
  await mkdir(join(root, "data", "build"), { recursive: true });
  await writeFileAtomic(join(root, SENT_PATH), new TextEncoder().encode(JSON.stringify(state)));
}

const SentFile = z.object({
  at: z.string(),
  hashes: z.record(z.string(), z.string()),
  programme: z
    .object({
      slug: z.string(),
      weeks: z.array(
        z.looseObject({
          week: z.number(),
          days: z.record(z.string(), z.unknown()),
          doses: z.record(z.string(), z.record(z.string(), z.unknown())),
          rounds: z.record(z.string(), z.record(z.string(), z.number())).optional(),
        }),
      ),
    })
    .nullable(),
});

/** Dernier envoi ; `null` : jamais envoyé depuis ce lot, ou fichier illisible. */
export async function readSent(root: string): Promise<SentState | null> {
  try {
    const parsed = SentFile.safeParse(JSON.parse(await readFile(join(root, SENT_PATH), "utf8")));
    return parsed.success ? (parsed.data as unknown as SentState) : null;
  } catch {
    return null;
  }
}

/** Tout ce qu'une semaine dit, à plat : un jour ou une étape (dose et tours) par clé. */
function weekParts(w: ResolvedWeek): Map<string, string> {
  const parts = new Map<string, string>();
  for (const [day, plan] of Object.entries(w.days)) parts.set(day, JSON.stringify(plan));
  const add = (seance: string, step: string, value: unknown) => {
    const key = `${seance}/${step}`;
    parts.set(key, `${parts.get(key) ?? ""}${JSON.stringify(value)}`);
  };
  for (const [seance, steps] of Object.entries(w.doses))
    for (const [step, dose] of Object.entries(steps)) add(seance, step, dose);
  for (const [seance, steps] of Object.entries(w.rounds ?? {}))
    for (const [step, count] of Object.entries(steps)) add(seance, step, count);
  return parts;
}

const changedKeys = (a: Map<string, string>, b: Map<string, string>): string[] =>
  [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k));

/** Changements depuis l'envoi : un par note ou image, un par jour ou étape du plan, quel que soit le nombre de semaines touchées. */
export function countUnsent(sent: SentState, now: SentState): number {
  const files = (s: SentState) => new Map(Object.entries(s.hashes));
  const changed = changedKeys(files(sent), files(now));
  if (sent.programme?.slug !== now.programme?.slug)
    return changed.filter((path) => !path.startsWith(PROGRAMMES)).length + 1;
  const [before, after] = [sent.programme?.weeks ?? [], now.programme?.weeks ?? []];
  const common = Math.min(before.length, after.length);
  const parts = new Set<string>();
  for (let i = 0; i < common; i++)
    for (const k of changedKeys(weekParts(before[i]!), weekParts(after[i]!))) parts.add(k);
  return changed.length + parts.size + (before.length === after.length ? 0 : 1);
}
