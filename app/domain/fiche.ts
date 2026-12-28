import { z } from "zod";
import { isLive, type JournalEntry } from "./journal.ts";
import { NoteError, parseNote } from "./note.ts";
import { Intensity } from "./pain.ts";
import { TRENDS } from "./trend.ts";

/**
 * Fiche du profil : ce que la page Profil du studio montre. Jamais dans le bundle, sauf le nom des
 * endroits surveillés et leur dernière intensité (`bundleEndroits`).
 */
export const FICHE_PATH = "data/profil/fiche.md";

const text = z.string().trim().min(1);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const fact = z.object({ valeur: text, detail: text.optional() }).strict();
const id = z.string().regex(/^[a-z0-9-]+$/);
const unique = (list: readonly { id: string }[]) =>
  new Set(list.map((x) => x.id)).size === list.length;

/** Ce qu'une ligne de l'historique suit. */
export const FAMILIES = ["activite", "gene", "soin"] as const;
export type Family = (typeof FAMILIES)[number];
/** `suspendu` : fait puis arrêté dans le mois ; `arret` : un arrêt noté, rien de fait. */
export const MOMENT_KINDS = [
  "fait",
  "partie",
  "suspendu",
  "arret",
  "gene",
  "soin",
  "soin-sans-mois",
] as const;
export type MomentKind = (typeof MOMENT_KINDS)[number];

const Moment = z
  .object({
    texte: text,
    /** La date telle qu'elle se lit (« 26 et 27 mai ») ; `du` et `au` placent sur la frise. */
    quand: text,
    du: month,
    au: month,
    sorte: z.enum(MOMENT_KINDS),
    /** Lignes de la frise. */
    lignes: z.array(id).default([]),
    /** Avis de soignant à lire. */
    avis: id.optional(),
    /** Plusieurs rendez-vous dans le même moment. */
    nombre: z.number().int().positive().optional(),
  })
  .strict()
  .refine((m) => m.du <= m.au, { path: ["au"] });
export type Moment = z.infer<typeof Moment>;

/** Un jour (ou une période) d'un endroit : des mots, un sens, une intensité ; un seul suffit. */
const EndroitNote = z
  .object({
    du: day,
    au: day.optional(),
    /** Les mots de l'utilisateur, tels quels. */
    texte: text.optional(),
    tendance: z.enum(TRENDS).optional(),
    intensite: Intensity.optional(),
  })
  .strict()
  .refine((n) => !n.au || n.du <= n.au, { path: ["au"] })
  .refine((n) => n.texte || n.tendance || n.intensite !== undefined, { path: ["note"] });
export type EndroitNote = z.infer<typeof EndroitNote>;

const Endroit = z
  .object({
    id,
    titre: text,
    /** Sur la silhouette (repère de `body-map.ts`), vue de face ou de dos. */
    points: z
      .array(z.object({ face: z.enum(["face", "dos"]), x: z.number(), y: z.number() }).strict())
      .default([]),
    /** Ce qui ne change pas d'une note à l'autre. */
    precision: text.optional(),
    plan: text.optional(),
    notes: z.array(EndroitNote).default([]),
  })
  .strict();
export type Endroit = z.infer<typeof Endroit>;

const Avis = z
  .object({
    id,
    titre: text,
    qui: text,
    /** Telle qu'elle se lit : un avis n'a parfois qu'un mois. */
    date: text,
    /** Endroits surveillés que l'avis concerne. */
    endroits: z.array(id).default([]),
    /** Phrases montrées, tirées du texte. */
    extraits: z.array(text).default([]),
    /** Le document recopié : ce qui compte, ce qui vient avant, l'en-tête. */
    texte: text.optional(),
    avant: text.optional(),
    entete: text.optional(),
    remarque: text.optional(),
  })
  .strict();
export type Avis = z.infer<typeof Avis>;

export const Fiche = z
  .object({
    naissance: day.optional(),
    /** En centimètres. */
    taille: z.number().int().positive().optional(),
    quotidien: fact.optional(),
    maintenant: fact.optional(),
    /** Poids visé, dit en mots (« 73, puis 71 »). */
    poidsVise: text.optional(),
    pesees: z.array(z.object({ date: day, kg: z.number().positive() }).strict()).default([]),
    endroits: z.array(Endroit).refine(unique).default([]),
    rendezvous: z
      .object({
        titre: text,
        date: day,
        apporter: z.array(text).default([]),
        demander: z.array(text).default([]),
      })
      .strict()
      .optional(),
    /** Avis de soignants, cités tels quels, le plus récent en premier. */
    avis: z.array(Avis).refine(unique).default([]),
    historique: z
      .object({
        lignes: z
          .array(
            z.object({ id, famille: z.enum(FAMILIES), nom: text, endroit: id.optional() }).strict(),
          )
          .refine(unique)
          .default([]),
        moments: z.array(Moment).default([]),
      })
      .strict()
      .default({ lignes: [], moments: [] }),
  })
  .strict();
export type Fiche = z.infer<typeof Fiche>;

/** Champs vidés à l'écran : retirés, jamais écrits vides. */
export function cleanFiche(draft: unknown): unknown {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.trim() || undefined;
    if (Array.isArray(v)) return v.map(walk).filter((x) => x !== undefined);
    if (v === null || typeof v !== "object") return v ?? undefined;
    return Object.fromEntries(
      Object.entries(v)
        .map(([k, x]) => [k, walk(x)] as const)
        .filter(([, x]) => x !== undefined),
    );
  };
  const out = walk(draft) as Record<string, unknown>;
  for (const key of ["quotidien", "maintenant"])
    if (Object.keys(out[key] ?? {}).length === 0) delete out[key];
  const visit = out.rendezvous as Record<string, unknown> | undefined;
  if (visit && !visit.titre && !visit.date) delete out.rendezvous;
  return out;
}

/** Un endroit retiré : les avis et la frise ne le citent plus, leurs textes restent. */
export function removeEndroit(fiche: Fiche, gone: string): void {
  fiche.endroits = fiche.endroits.filter((e) => e.id !== gone);
  for (const a of fiche.avis) a.endroits = a.endroits.filter((e) => e !== gone);
  for (const l of fiche.historique.lignes) if (l.endroit === gone) delete l.endroit;
}
export function removeAvis(fiche: Fiche, gone: string): void {
  fiche.avis = fiche.avis.filter((a) => a.id !== gone);
  for (const m of fiche.historique.moments) if (m.avis === gone) delete m.avis;
}
/** Ligne de la frise qui suit cet endroit, créée après les autres gênes si elle manque. */
export function lineOfEndroit(fiche: Fiche, id: string): string {
  const { lignes } = fiche.historique;
  const found = lignes.find((l) => l.endroit === id);
  if (found) return found.id;
  const nom = fiche.endroits.find((e) => e.id === id)?.titre ?? id;
  return addLine(fiche, "gene", nom, id);
}
export function addLine(fiche: Fiche, famille: Family, nom: string, endroit?: string): string {
  const { lignes } = fiche.historique;
  const id = freeId("ligne", lignes);
  const order = (f: Family) => FAMILIES.indexOf(f);
  const at = lignes.findIndex((l) => order(l.famille) > order(famille));
  lignes.splice(at < 0 ? lignes.length : at, 0, { id, famille, nom, ...(endroit && { endroit }) });
  return id;
}
/** Identifiant libre : `endroit-6`. */
export function freeId(prefix: string, list: readonly { id: string }[]): string {
  let n = list.length + 1;
  while (list.some((x) => x.id === `${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

/** L'erreur dit où, jamais ce qui est écrit : ni valeur, ni clé inconnue, ni extrait YAML. */
export function parseFiche(raw: string): { fiche: Fiche | null; error: string | null } {
  try {
    const r = Fiche.safeParse(parseNote(raw).data);
    if (r.success) return { fiche: r.data, error: null };
    const at = [...new Set(r.error.issues.map((i) => i.path.join(".")).filter(Boolean))];
    return { fiche: null, error: `À corriger dans Obsidian : ${at.join(", ") || "l'en-tête"}.` };
  } catch (e) {
    if (e instanceof NoteError)
      return { fiche: null, error: "À corriger dans Obsidian : l'en-tête." };
    throw e;
  }
}

export function ageAt(birth: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}

/** Pesées de la fiche et du journal ; le même jour, le journal l'emporte. */
export function weighIns(
  fiche: Pick<Fiche, "pesees">,
  entries: readonly JournalEntry[],
): { date: string; kg: number }[] {
  const by = new Map(fiche.pesees.map((p) => [p.date, p.kg]));
  for (const e of entries)
    if (e.kind === "releve" && e.unit === "poids" && isLive(e)) by.set(e.date, e.value);
  return [...by].map(([date, kg]) => ({ date, kg })).sort((a, b) => b.date.localeCompare(a.date));
}
