import { z } from "zod";
import type { Bundle } from "./bundle.ts";
import { bilansOn, citedTests } from "./bilan-days.ts";
import {
  isLive,
  type JournalEntry,
  type ReleveEntry,
  type ReleveMode,
  type Sides,
} from "./journal.ts";
import { markRemoved } from "./gestures.ts";
import { DAYS, MOVEMENTS, type Day } from "./schema.ts";
import { dayOf, mondayOf, programmeWeek } from "./week.ts";

/**
 * Repères (lot 15) : de petits tests choisis par l'utilisateur, chacun avec son chemin de paliers.
 * Un palier atteint reste atteint ; jamais de série, de badge, de retard ni de comparaison.
 */
export { REPERE_KINDS, type RepereKind } from "./repere-kind.ts";

const REPERE_PARTS = ["force", "geste", "souplesse", "mesure"] as const;
export type ReperePart = (typeof REPERE_PARTS)[number];

const common = {
  label: z.string().trim().min(1),
  /** Nom court, pour la page Plan ; jamais dans le bundle. */
  court: z.string().trim().min(1).max(24).optional(),
  how: z.array(z.string().trim().min(1)).default([]),
  /** Toutes les n semaines. */
  every: z.number().int().min(1).default(1),
  order: z.number().int().min(0).default(100),
  /** En pause (décidé par l'utilisateur ou un soignant) : montré, jamais proposé. */
  status: z.literal("paused").optional(),
  statusNote: z.string().optional(),
  /** Ce que le résultat change, en une phrase ; montrée au téléphone après un relevé (lot 16d). */
  decides: z.string().trim().min(1).optional(),
  /** Gestes de renfo que le test mesure. */
  movements: z.array(z.enum(MOVEMENTS)).min(1).optional(),
  /** Objectifs du profil servis (`id`) : pour le coach seulement, jamais dans le bundle. */
  objectifs: z.array(z.string().trim().min(1)).min(1).optional(),
  /** Rangement dans Mes tests (lot 17) ; absent : « mesure ». */
  part: z.enum(REPERE_PARTS).optional(),
  /** Une image par palier (nom de PNG du catalogue) ; `null` : texte seul. Longueur vérifiée à la compilation. */
  images: z.array(z.string().trim().min(1).nullable()).min(1).optional(),
  /** Titre de l'écran du bilan ; absent : `label`. */
  question: z.string().trim().min(1).optional(),
  /** Fait partie du bilan de départ (lot 18) ; exige `images`, vérifié à la compilation. */
  depart: z.literal(true).optional(),
};

const ascending = (p: number[]) => p.every((x, i) => i === 0 || x > p[i - 1]!);

/** Lignes de repère neutres, tracées en tirets sur la courbe ; libellés écrits par l'utilisateur. */
const Lines = z
  .array(z.object({ valeur: z.number().positive(), libelle: z.string().trim().min(1) }).strict())
  .min(1)
  .max(3)
  .optional();

/**
 * Nombre (répétitions), temps (secondes), distance (km) ; poids : kilos en moins depuis le premier
 * relevé, jamais un poids visé dans le fichier ; palier : des marches en toutes lettres.
 * Un test chiffré peut porter jusqu'à trois `lignes` de repère (lot 21) : des valeurs et des
 * libellés choisis par l'utilisateur, jamais une catégorie.
 */
const Valued = z
  .object({
    kind: z.enum(["nombre", "temps", "distance", "poids"]),
    ...common,
    paliers: z.array(z.number().positive()).min(1).refine(ascending, "paliers croissants attendus"),
    lignes: Lines,
  })
  .strict();
/** Longueur (centimètres) : une mesure sans paliers, donc jamais de palier atteint ni suivant. */
const Length = z
  .object({
    kind: z.literal("longueur"),
    ...common,
    paliers: z.array(z.number()).max(0).default([]),
    lignes: Lines,
  })
  .strict();
const Steps = z
  .object({
    kind: z.literal("palier"),
    ...common,
    paliers: z.array(z.string().trim().min(1)).min(1),
    /** Ce que le test compte avec la marche : des fois ou des secondes (lot 18). */
    amount: z.enum(["fois", "secondes"]).optional(),
    /** Se fait un côté puis l'autre : un niveau noté par côté (lot 20). */
    sides: z.literal(true).optional(),
    /** Première marche proposée au bilan de départ (rang à partir de 1). */
    debut: z.number().int().min(1).optional(),
    /**
     * Révisions de l'ordre des paliers (lot 19f) : `avant` = libellés d'avant, dans l'ancien ordre ;
     * le téléphone remappe les relevés dont le texte colle (`app/domain/renumber.ts`), une fois par `id`.
     */
    renumbers: z
      .array(
        z
          .object({
            id: z.string().trim().min(1),
            avant: z.array(z.string().trim().min(1)).min(1),
          })
          .strict(),
      )
      .min(1)
      .optional(),
  })
  .strict();

/** Note de `data/reperes/`. */
export const RepereFrontmatter = z.discriminatedUnion("kind", [Valued, Length, Steps]);
export type RepereFrontmatter = z.infer<typeof RepereFrontmatter>;

/** Repère du bundle : la note et son slug. */
const slug = { slug: z.string().min(1) };
export const Repere = z.discriminatedUnion("kind", [
  Valued.extend(slug),
  Length.extend(slug),
  Steps.extend(slug),
]);
export type Repere = z.infer<typeof Repere>;

const num = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/** « 45 s », « 1 min 20 », « 2 min ». */
const seconds = (s: number) => {
  if (s < 60) return `${s} s`;
  const rest = s % 60;
  return `${Math.floor(s / 60)} min${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`;
};

export { RELEVE_MODES, type ReleveMode } from "./journal.ts";

const MODE_TEXT: Record<ReleveMode, string> = {
  declare: "Jamais essayé",
  inconnu: "Je ne sais pas",
  passe: "Passé",
};

/**
 * Valeur relevée, en texte ; pour des marches, la dernière atteinte (0 : aucune encore),
 * suivie de la quantité (« Complètes, 15 fois ») si elle est connue.
 */
export function valueText(r: Repere, value: number, amount?: number): string {
  switch (r.kind) {
    case "nombre":
      return `${num(value)} fois`;
    case "temps":
      return seconds(value);
    case "distance":
      return `${num(value)} km`;
    case "poids":
      return `${num(value)} kg`;
    case "longueur":
      return `${num(value)} cm`;
    case "palier": {
      if (value <= 0) return "Pas encore";
      const name = r.paliers[value - 1] ?? r.paliers.at(-1)!;
      if (amount === undefined || !r.amount) return name;
      return `${name}, ${amount}${r.amount === "fois" ? " fois" : " s"}`;
    }
  }
}

/** Le test se note par côté. */
export const isSided = (r: Repere): boolean => r.kind === "palier" && r.sides === true;

/** Niveau retenu de deux côtés : celui du moins facile. */
export const sidesValue = (s: Sides): number => Math.min(s.left, s.right);

/** « Gauche : Genou au mur, droite : Pas encore » ; un constat, jamais une alerte. */
export const sidesText = (r: Repere, s: Sides): string =>
  `Gauche : ${valueText(r, s.left)}, droite : ${valueText(r, s.right)}`;

/** Libellé d'un palier du chemin. */
export function palierText(r: Repere, index: number): string {
  const p = r.paliers[index];
  if (typeof p === "string") return p;
  if (p === undefined) return "";
  return r.kind === "poids" ? `${num(p)} kg en moins` : valueText(r, p);
}

/** Un relevé par repère et par jour : refaire remplace. */
const releveId = (date: string, repere: string): string => `releve-${date}-${repere}`;

export function releveEntry(a: {
  repere: Repere;
  date: string;
  value: number;
  amount?: number;
  sides?: Sides;
  mode?: ReleveMode;
  time?: string;
  fasting?: true;
  note?: string;
  now: string;
}): ReleveEntry {
  const note = a.note?.trim();
  const text = a.mode && a.value === 0 ? MODE_TEXT[a.mode] : valueText(a.repere, a.value, a.amount);
  return {
    kind: "releve",
    id: releveId(a.date, a.repere.slug),
    date: a.date,
    repere: a.repere.slug,
    label: a.repere.label,
    value: a.value,
    text,
    unit: a.repere.kind,
    ...(a.amount !== undefined && { amount: a.amount }),
    ...(a.sides && { sides: { left: a.sides.left, right: a.sides.right } }),
    ...(a.mode && { mode: a.mode }),
    ...(a.time && { time: a.time }),
    ...(a.fasting && { fasting: a.fasting }),
    ...(note && { note }),
    updatedAt: a.now,
  };
}

/** Conditions d'une pesée, à la suite de sa date : « , 09:50, à jeun » ; vide si rien n'est dit. */
export const conditionsText = (e: Pick<ReleveEntry, "time" | "fasting">): string =>
  `${e.time ? `, ${e.time}` : ""}${e.fasting ? ", à jeun" : ""}`;

/**
 * Écritures d'une saisie, à passer d'un coup à `saveEntries`. Date changée en correction :
 * l'ancien résultat est effacé (la fusion propage). Un résultat déjà à la nouvelle date est remplacé.
 */
export function releveChanges(a: {
  repere: Repere;
  date: string;
  value: number;
  amount?: number;
  sides?: Sides;
  mode?: ReleveMode;
  time?: string;
  fasting?: true;
  note?: string;
  editing?: ReleveEntry;
  now: string;
}): ReleveEntry[] {
  const entry = releveEntry(a);
  const { editing } = a;
  return editing && editing.id !== entry.id ? [entry, markRemoved(editing, a.now)] : [entry];
}

/** Résultat vivant d'un test à une date. */
export const releveAt = (
  entries: readonly JournalEntry[],
  repere: string,
  date: string,
): ReleveEntry | undefined =>
  entries.find(
    (e): e is ReleveEntry =>
      e.kind === "releve" && e.repere === repere && e.date === date && !e.removed,
  );

/**
 * Bilan de départ (lot 18) : les repères marqués `depart`, jamais ceux en pause. Tri par `order`,
 * puis ordre du fichier (tri stable). Ici et non dans `depart.ts` : `weekTest` en a besoin, et
 * `depart.ts` lit ce fichier (pas d'import croisé).
 */
export const departReperes = (reperes: readonly Repere[]): Repere[] =>
  reperes
    .filter((r) => r.depart === true && r.status !== "paused")
    .sort((a, b) => a.order - b.order);

/** Repères du départ sans aucun relevé vivant (tout `mode`, ancienne mesure comprise). */
export function departMissing(
  reperes: readonly Repere[],
  entries: readonly JournalEntry[],
): Repere[] {
  const noted = new Set(
    entries.filter((e): e is ReleveEntry => e.kind === "releve" && isLive(e)).map((e) => e.repere),
  );
  return departReperes(reperes).filter((r) => !noted.has(r.slug));
}

export const repereQuestion = (r: Repere): string => r.question ?? r.label;
export const reperePart = (r: Repere): ReperePart => r.part ?? "mesure";

/**
 * Relevé fait quand le test mesurait autre chose : gardé à l'historique, jamais compté comme palier.
 * Sans `unit` (relevé d'avant le lot 17), seul un test à marches le reconnaît, à son texte.
 */
export function isOldMeasure(r: Repere, e: ReleveEntry): boolean {
  if (e.unit !== undefined) return e.unit !== r.kind;
  return r.kind === "palier" && !r.paliers.includes(e.text);
}

/** Valeur qu'un relevé peut porter : une marche existante pour un palier (0 avec un mode), un poids ou une longueur non nuls. */
export function isValidValue(r: Repere, value: number, mode?: ReleveMode): boolean {
  if (r.kind === "palier")
    return Number.isInteger(value) && value >= (mode ? 0 : 1) && value <= r.paliers.length;
  return r.kind === "poids" || r.kind === "longueur" ? value > 0 : value >= 0;
}

/** Rang (à partir de 1, 0 = aucun) du palier atteint par une valeur. */
export const rankOf = (r: Repere, value: number): number =>
  r.kind === "palier"
    ? value
    : r.paliers.filter((p) => Math.round(p * 10) <= Math.round(value * 10)).length;

/** Image du palier atteint ; `null` : aucune, ou texte seul. Pas d'image pour une pesée. */
export function imageOf(r: Repere, value: number): string | null {
  if (r.kind === "poids") return null;
  const rank = rankOf(r, value);
  return rank > 0 ? (r.images?.[rank - 1] ?? null) : null;
}

/** Relevés d'un repère, du plus ancien au plus récent. */
export const relevesOf = (entries: readonly JournalEntry[], slug: string): ReleveEntry[] =>
  entries
    .filter((e): e is ReleveEntry => e.kind === "releve" && e.repere === slug)
    .sort((a, b) => a.date.localeCompare(b.date));

/** Paliers atteints à la meilleure valeur connue : jamais repris. */
function reachedCount(r: Repere, all: readonly ReleveEntry[]): number {
  // Un relevé déclaré, inconnu ou passé donne le niveau, jamais un palier atteint (lot 18).
  const releves = all.filter((e) => e.mode === undefined && !isOldMeasure(r, e));
  if (releves.length === 0) return 0;
  if (r.kind === "palier")
    return Math.min(r.paliers.length, Math.max(...releves.map((e) => e.value)));
  const first = releves[0]!.value;
  // Dixièmes entiers : 60,2 − 59,7 doit valoir 0,5.
  const gains = releves.map((e) =>
    Math.round((r.kind === "poids" ? first - e.value : e.value) * 10),
  );
  const best = Math.max(...gains);
  return r.paliers.filter((p) => Math.round(p * 10) <= best).length;
}

/** Date où chaque palier du chemin a été atteint la première fois ; `undefined` : pas encore. */
export function palierDates(r: Repere, releves: readonly ReleveEntry[]): (string | undefined)[] {
  const dates: (string | undefined)[] = r.paliers.map(() => undefined);
  releves.forEach((e, i) => {
    const count = reachedCount(r, releves.slice(0, i + 1));
    for (let k = 0; k < count; k++) dates[k] ??= e.date;
  });
  return dates;
}

export type RepereView = {
  repere: Repere;
  releves: ReleveEntry[];
  last?: ReleveEntry;
  reached: number;
  /** Prochain palier ; absent : chemin au bout. */
  next?: string;
  paused: boolean;
  /** À refaire cette semaine (ou jamais fait) ; toujours faux en pause. */
  due: boolean;
};

const addWeeks = (monday: string, n: number): string =>
  new Date(Date.parse(`${monday}T00:00:00Z`) + n * 7 * 86_400_000).toISOString().slice(0, 10);

/**
 * Lundi de la semaine où le test revient ; `undefined` : jamais fait. Une ancienne mesure ne compte
 * pas : un test converti est à refaire.
 */
const dueMonday = (v: RepereView): string | undefined => {
  const last = v.releves.filter((e) => !isOldMeasure(v.repere, e)).at(-1);
  return last ? addWeeks(mondayOf(last.date), v.repere.every) : undefined;
};

export function repereView(
  repere: Repere,
  entries: readonly JournalEntry[],
  today: string,
): RepereView {
  const releves = relevesOf(entries, repere.slug);
  const last = releves.at(-1);
  const reached = reachedCount(repere, releves);
  const paused = repere.status === "paused";
  const v: RepereView = {
    repere,
    releves,
    reached,
    paused,
    due: false,
    ...(last && { last }),
    ...(reached < repere.paliers.length && { next: palierText(repere, reached) }),
  };
  const monday = dueMonday(v);
  return { ...v, due: !paused && (monday === undefined || monday <= mondayOf(today)) };
}

export const repereViews = (
  reperes: readonly Repere[],
  entries: readonly JournalEntry[],
  today: string,
): RepereView[] => reperes.map((r) => repereView(r, entries, today));

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Test à faire d'après les tests du programme : un par jour prévu, de ce jour au dimanche. */
function plannedTest(
  views: readonly RepereView[],
  tests: readonly { week: number; day: Day; repere: string }[],
  today: string,
  week: number,
): RepereView | null {
  const monday = mondayOf(today);
  const todayIndex = DAYS.indexOf(dayOf(today));
  const pending = tests
    .filter((t) => t.week === week && DAYS.indexOf(t.day) <= todayIndex)
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day))
    .flatMap((t) => {
      const v = views.find((x) => x.repere.slug === t.repere && !x.paused);
      const noted = v?.releves.some(
        (e) => isLive(e) && !isOldMeasure(v.repere, e) && mondayOf(e.date) === monday,
      );
      return v && !noted ? [v] : [];
    });
  return pending[0] ?? null;
}

/**
 * Ce que l'accueil propose : une chose au plus. Programme avec `tests` : celui du jour, tant qu'il
 * n'est pas noté cette semaine ; sinon un seul par semaine (celui qui attend depuis le plus
 * longtemps), sans les tests d'une séance de bilan. La pesée reste à part ; elle passe devant le
 * jour de la semaine de la dernière. Une longueur vient en dernier, et ne compte pas comme un test.
 */
function weeklyTest(
  views: readonly RepereView[],
  today: string,
  plan: { tests: readonly { week: number; day: Day; repere: string }[]; week: number } | null,
  cited: ReadonlySet<string>,
): RepereView | null {
  const weight = views.find((v) => v.repere.kind === "poids" && v.due);
  if (weight?.last && weekday(weight.last.date) === weekday(today)) return weight;
  const measure = weight ?? views.find((v) => v.repere.kind === "longueur" && v.due) ?? null;
  if (plan) return plannedTest(views, plan.tests, today, plan.week) ?? measure;
  const tests = views.filter(
    (v) => v.repere.kind !== "poids" && v.repere.kind !== "longueur" && !cited.has(v.repere.slug),
  );
  const monday = mondayOf(today);
  const doneThisWeek = tests.some((v) =>
    v.releves.some((e) => !isOldMeasure(v.repere, e) && mondayOf(e.date) === monday),
  );
  const due = doneThisWeek ? [] : tests.filter((v) => v.due);
  // Tri stable : à attente égale, l'ordre des notes ; jamais fait d'abord.
  const test = [...due].sort((a, b) => (dueMonday(a) ?? "").localeCompare(dueMonday(b) ?? ""))[0];
  return test ?? measure;
}

/** Le test que l'accueil et Suivi proposent : la seule porte vers `weeklyTest`. */
export function weekTest(a: {
  bundle: Bundle | null;
  entries: readonly JournalEntry[];
  today: string;
}): RepereView | undefined {
  if (bilansOn({ bundle: a.bundle, entries: a.entries, date: a.today }).length > 0)
    return undefined;
  // Tant que le bilan de départ manque, pas de test de la semaine (lot 18).
  if (departMissing(a.bundle?.reperes ?? [], a.entries).length > 0) return undefined;
  const programme = a.bundle?.programme;
  const w = programme && programmeWeek(programme, a.today);
  const plan =
    programme?.tests && w?.phase === "during" ? { tests: programme.tests, week: w.week } : null;
  const views = repereViews(a.bundle?.reperes ?? [], a.entries, a.today);
  return weeklyTest(views, a.today, plan, citedTests(a.bundle)) ?? undefined;
}

export const GROUP_TITLES: Record<ReperePart, string> = {
  force: "Force",
  geste: "Gestes",
  souplesse: "Souplesse",
  mesure: "Mesures",
};

/** Mes tests par partie, dans l'ordre de `REPERE_PARTS` ; groupe vide absent, tests en pause exclus. */
export function repereGroups(
  views: readonly RepereView[],
): { part: ReperePart; title: string; views: RepereView[] }[] {
  return REPERE_PARTS.map((part) => ({
    part,
    title: GROUP_TITLES[part],
    views: views.filter((v) => !v.paused && reperePart(v.repere) === part),
  })).filter((g) => g.views.length > 0);
}

/** Palier franchi par ce relevé (le plus haut) ; `null` si rien de neuf. */
export function newPalier(
  repere: Repere,
  entries: readonly JournalEntry[],
  id: string,
): string | null {
  const all = relevesOf(entries, repere.slug);
  const e = all.find((x) => x.id === id);
  if (!e) return null;
  const before = reachedCount(
    repere,
    all.filter((x) => x.date < e.date),
  );
  const after = reachedCount(
    repere,
    all.filter((x) => x.date <= e.date),
  );
  return after > before ? palierText(repere, after - 1) : null;
}

/** Saisie « 60,2 » ou « 60.2 » ; `null` si ce n'est pas un nombre utilisable. */
export function parseValue(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(Number(t) * 10) / 10;
}
