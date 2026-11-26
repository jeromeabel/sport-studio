import { z } from "zod";
import { joinCues, serializeNote } from "../domain/note";
import { parseDose } from "../domain/parse-dose";
import {
  EXERCISE_TYPES,
  formatZodError,
  type DayItem,
  type DayPlan,
  type Dose,
  type Range,
} from "../domain/schema";

const VAULT_DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] as const;
const DAY_MAP = {
  Lun: "lun",
  Mar: "mar",
  Mer: "mer",
  Jeu: "jeu",
  Ven: "ven",
  Sam: "sam",
  Dim: "dim",
} as const;
type VaultDay = (typeof VAULT_DAYS)[number];

const num = z.number().positive();
const VaultRange = z.union([num, z.tuple([num, num])]);

const Kw = z
  .object({
    sets: VaultRange.nullish(),
    reps: VaultRange.nullish(),
    hold: VaultRange.nullish(),
    rest: num.nullish(),
    side: z.boolean().nullish(),
    freq: z.union([z.string(), z.number()]).nullish(),
    loop: z.union([z.string(), z.number()]).nullish(),
  })
  .strict();

const slug = z.string().regex(/^[a-z0-9-]+$/, "slug invalide (a-z, 0-9, -)");

export const VaultExportSchema = z.object({
  exos: z.array(
    z.object({
      slug,
      name: z.string().min(1),
      type: z.enum(EXERCISE_TYPES),
      cues: z.array(z.string()),
      labels: z.array(z.string()),
      dose: z.object({ kw: Kw, text: z.string(), alt: Kw.optional() }),
    }),
  ),
  seances: z.array(
    z.object({
      key: slug,
      title: z.string().min(1),
      days: z.array(z.enum([...VAULT_DAYS, "Bureau"])),
      when: z.string(),
      note: z.string(),
      phases: z.array(
        z.object({
          title: z.string(),
          subtitle: z.string(),
          steps: z.array(
            z.object({
              slug: slug.nullable(),
              label: z.string().min(1),
              detail: z.string(),
              days: z.array(z.enum([...VAULT_DAYS, "Bureau"])).nullable(),
            }),
          ),
        }),
      ),
    }),
  ),
  week: z.array(
    z.tuple([z.enum(VAULT_DAYS), z.array(z.string()), z.string(), z.string(), z.string()]),
  ),
  rules: z.record(z.string(), z.array(z.string())),
});
export type VaultExport = z.infer<typeof VaultExportSchema>;
type Kw = z.infer<typeof Kw>;

/** Valide le JSON sorti par `export_vault.py` ; erreurs `export du vault : champ : problème`. */
export function parseVaultExport(
  json: unknown,
): { ok: true; value: VaultExport } | { ok: false; errors: string[] } {
  const r = VaultExportSchema.safeParse(json);
  return r.success
    ? { ok: true, value: r.data }
    : { ok: false, errors: formatZodError("export du vault", r.error) };
}

const toRange = (v: number | [number, number]): Range =>
  Array.isArray(v) ? (v[0] < v[1] ? v : v[0]) : v;

const doseFromKw = (kw: Kw): Dose | undefined => {
  const dose: Dose = {
    ...(kw.sets != null && { sets: toRange(kw.sets) }),
    ...(kw.reps != null && { reps: toRange(kw.reps) }),
    ...(kw.hold != null && { hold: toRange(kw.hold) }),
    ...(kw.rest != null && { rest: kw.rest }),
    ...(kw.side && { side: true }),
  };
  return Object.keys(dose).length > 0 ? dose : undefined;
};

const mapDays = (days: readonly string[]) =>
  days.filter((d): d is VaultDay => d in DAY_MAP).map((d) => DAY_MAP[d]);

const paragraphs = (...parts: string[]) => {
  const kept = parts.filter((p) => p !== "");
  return kept.length > 0 ? `${kept.join("\n\n")}\n` : "";
};

/** JSON du vault → notes du studio (pur). Aucun `status` n'est posé. */
export function migrateVault(
  v: VaultExport,
  opts: { start: string; today: string; newId: () => string },
): { path: string; content: string }[] {
  const exercises = v.exos.map((e) => {
    const dose = doseFromKw(e.dose.kw);
    const free = e.dose.kw.freq != null || e.dose.kw.loop != null || e.dose.alt !== undefined;
    const label = e.labels.filter((l) => l !== "").join(" · ") || e.name;
    const data = {
      name: e.name,
      type: e.type,
      zones: [],
      ...(dose && { dose }),
      ...(free && { doseNote: e.dose.text }),
      postures: [{ image: `${e.slug}.png`, label }],
      private: true,
    };
    return {
      path: `data/catalogue/${e.slug}.md`,
      content: serializeNote(data, joinCues(e.cues, `Migré du vault le ${opts.today}.\n`)),
    };
  });

  const seances = v.seances.map((s) => {
    const phases = s.phases.map((p) => ({
      title: p.title,
      ...(p.subtitle !== "" && { subtitle: p.subtitle }),
      steps: p.steps.map((st) => {
        const dose = parseDose(st.detail, p.subtitle);
        const days = st.days ? mapDays(st.days) : [];
        return {
          id: opts.newId(),
          ...(st.slug !== null && { slug: st.slug }),
          label: st.label,
          ...(st.detail !== "" && { detail: st.detail }),
          ...(dose && { dose }),
          ...(days.length > 0 && { days }),
        };
      }),
    }));
    const data = { title: s.title, ...(s.days.includes("Bureau") && { quick: true }), phases };
    return {
      path: `data/seances/${s.key}.md`,
      content: serializeNote(data, paragraphs(s.when, s.note)),
    };
  });

  const days: Partial<Record<(typeof DAY_MAP)[VaultDay], DayPlan>> = {};
  for (const [day, types, morning, evening, duration] of v.week) {
    const karate = types.includes("karate");
    const items: DayItem[] = v.seances
      .filter((s) => s.days.includes(day))
      .map((s, i) => ({ seance: s.key, ...(!karate && i === 0 && { main: true }) }));
    if (karate) items.push({ activity: "karate", label: "Karaté", main: true });
    if (items.length === 0) continue;
    const note = [morning, evening, duration].filter((t) => t !== "" && t !== "—").join(" · ");
    days[DAY_MAP[day]] = { ...(note !== "" && { note }), items };
  }
  const programme = {
    name: "Semaine type",
    start: opts.start,
    weeks: 4,
    goal: "",
    rules: Object.entries(v.rules).map(([title, items]) => ({ title, items })),
    blocks: [{ weeks: 4, days }],
  };

  return [
    ...exercises,
    ...seances,
    {
      path: `data/programmes/${opts.start.slice(0, 7)}-semaine.md`,
      content: serializeNote(programme, ""),
    },
  ];
}
