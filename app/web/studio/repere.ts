import { MOVEMENTS, type Movement } from "../../domain/schema";
import {
  RepereFrontmatter,
  REPERE_KINDS,
  type Repere,
  type RepereKind,
  type ReperePart,
} from "../../domain/reperes";
import { stripAccents } from "./text";
import { deepEqual } from "./equal";

export { REPERE_KINDS, type RepereKind, type ReperePart };

/** Même règle que `notePath("repere", …)` côté serveur. */
export const referencePath = (slug: string): string => `data/reperes/${slug}.md`;

/**
 * Formulaire plat d'un repère : listes en tableaux, nombres des paliers en texte (virgule permise),
 * champs vides = absents. `objectifs` (pour le coach) est gardé tel quel, jamais édité ici.
 */
export type RepereForm = {
  label: string;
  question: string;
  /** Nom court de la page Plan, gardé tel quel. */
  court: string;
  part: ReperePart | "";
  kind: RepereKind;
  how: string[];
  every: number;
  order: number;
  paused: boolean;
  statusNote: string;
  decides: string;
  movements: Movement[];
  objectifs: string[];
  /** Lignes de repère (test chiffré), gardées telles quelles, sans champ d'édition. */
  lignes: { valeur: number; libelle: string }[];
  /** Révisions de l'ordre des paliers, gardées telles quelles (écrites à la main). */
  renumbers: { id: string; avant: string[] }[];
  depart: boolean;
  /** Un texte par palier ; pour un type chiffré, le nombre écrit. */
  paliers: string[];
  /** Un nom de PNG du catalogue par palier, `null` : texte seul. */
  images: (string | null)[];
  amount: "" | "fois" | "secondes";
  /** Première marche proposée au bilan de départ (rang à partir de 1), 0 : aucune. */
  debut: number;
  /** Un niveau noté par côté. */
  sides: boolean;
};

export type PaliersChange = "identique" | "texte" | "ajout" | "renumerote";

export type RepereError = { field: string; message: string };

const VALUED: RepereKind[] = ["nombre", "temps", "distance", "poids", "longueur"];
export const isValued = (k: RepereKind): boolean => VALUED.includes(k);
/** Une longueur se note sans paliers : ni liste, ni images, ni bilan de départ. */
export const hasPaliers = (k: RepereKind): boolean => k !== "longueur";

export const emptyRepereForm = (kind: RepereKind = "nombre"): RepereForm => ({
  label: "",
  question: "",
  court: "",
  part: "",
  kind,
  how: [],
  every: 1,
  order: 100,
  paused: false,
  statusNote: "",
  decides: "",
  movements: [],
  objectifs: [],
  lignes: [],
  renumbers: [],
  depart: false,
  paliers: [""],
  images: [null],
  amount: "",
  debut: 0,
  sides: false,
});

const palierText = (p: string | number, valued: boolean): string =>
  valued ? String(p).replace(".", ",") : String(p);

export function repereForm(r: Repere): RepereForm {
  const paliers = r.paliers.map((p) => palierText(p, isValued(r.kind)));
  return {
    label: r.label,
    question: r.question ?? "",
    court: r.court ?? "",
    part: r.part ?? "",
    kind: r.kind,
    how: [...r.how],
    every: r.every,
    order: r.order,
    paused: r.status === "paused",
    statusNote: r.statusNote ?? "",
    decides: r.decides ?? "",
    movements: [...(r.movements ?? [])],
    objectifs: [...(r.objectifs ?? [])],
    lignes: r.kind === "palier" ? [] : (r.lignes ?? []).map((l) => ({ ...l })),
    renumbers:
      r.kind === "palier"
        ? (r.renumbers ?? []).map((x) => ({ id: x.id, avant: [...x.avant] }))
        : [],
    depart: r.depart === true,
    paliers,
    images: paliers.map((_, i) => r.images?.[i] ?? null),
    amount: r.kind === "palier" ? (r.amount ?? "") : "",
    debut: r.kind === "palier" ? (r.debut ?? 0) : 0,
    sides: r.kind === "palier" && r.sides === true,
  };
}

const toNumber = (s: string): number => Number(s.trim().replace(",", "."));

/** Frontmatter prêt pour `RepereFrontmatter` : rien de vide, valeurs par défaut omises. */
export function repereFrontmatter(f: RepereForm): Record<string, unknown> {
  const how = f.how.map((s) => s.trim()).filter(Boolean);
  const out: Record<string, unknown> = { kind: f.kind, label: f.label.trim() };
  if (hasPaliers(f.kind))
    out.paliers = isValued(f.kind) ? f.paliers.map(toNumber) : f.paliers.map((s) => s.trim());
  if (how.length) out.how = how;
  if (f.every !== 1) out.every = f.every;
  if (f.order !== 100) out.order = f.order;
  if (f.paused) out.status = "paused";
  if (f.statusNote.trim()) out.statusNote = f.statusNote.trim();
  if (f.decides.trim()) out.decides = f.decides.trim();
  if (f.movements.length) out.movements = MOVEMENTS.filter((m) => f.movements.includes(m));
  if (f.objectifs.length) out.objectifs = [...f.objectifs];
  if (f.lignes.length && isValued(f.kind)) out.lignes = f.lignes.map((l) => ({ ...l }));
  if (f.part) out.part = f.part;
  if (f.question.trim()) out.question = f.question.trim();
  if (f.court.trim()) out.court = f.court.trim();
  if (hasPaliers(f.kind)) {
    if (f.images.some((i) => i !== null)) out.images = f.images.map((i) => i || null);
    if (f.depart) out.depart = true;
  }
  if (f.kind === "palier") {
    if (f.amount) out.amount = f.amount;
    if (f.debut > 0) out.debut = f.debut;
    if (f.sides) out.sides = true;
    if (f.renumbers.length)
      out.renumbers = f.renumbers.map((x) => ({ id: x.id, avant: [...x.avant] }));
  }
  return out;
}

export const repereDirty = (a: RepereForm, b: RepereForm): boolean =>
  !deepEqual(repereFrontmatter(a), repereFrontmatter(b));

/** Erreurs du formulaire, une par champ en faute (le schéma complet joue encore côté serveur). */
export function repereErrors(f: RepereForm): RepereError[] {
  const errors: RepereError[] = [];
  const add = (field: string, message: string) => errors.push({ field, message });
  if (!f.label.trim()) add("label", "Le libellé est obligatoire.");
  if (hasPaliers(f.kind)) errors.push(...palierErrors(f));
  if (!Number.isInteger(f.every) || f.every < 1) add("every", "Au moins une semaine.");
  return errors;
}

function palierErrors(f: RepereForm): RepereError[] {
  const errors: RepereError[] = [];
  const add = (field: string, message: string) => errors.push({ field, message });
  if (f.paliers.length === 0) add("paliers", "Au moins un palier.");
  if (f.paliers.some((p) => !p.trim())) add("paliers", "Chaque palier a un texte.");
  else if (isValued(f.kind)) {
    const nums = f.paliers.map(toNumber);
    if (nums.some((n) => !Number.isFinite(n) || n <= 0)) {
      add("paliers", "Chaque palier est un nombre positif.");
    } else if (nums.some((n, i) => i > 0 && n <= nums[i - 1]!)) {
      add("paliers", "Les paliers vont en croissant.");
    }
  }
  if (f.images.length !== f.paliers.length) add("images", "Une image (ou texte seul) par palier.");
  if (f.depart && (f.images.length === 0 || f.images.some((i) => !i))) {
    add("images", "Le bilan de départ demande une image à chaque palier.");
  }
  if (f.kind === "palier" && f.debut > f.paliers.length) {
    add("debut", "La première marche doit être l'un des paliers.");
  }
  return errors;
}

/**
 * Ce que change l'édition des paliers d'un repère existant : les relevés déjà notés sont des
 * rangs, donc seuls un retouche de texte ou un ajout à la fin gardent leur sens.
 * Retirer, insérer ou échanger des paliers = `renumerote` (bloquant).
 */
export function paliersChange(avant: readonly string[], apres: readonly string[]): PaliersChange {
  if (apres.length < avant.length) return "renumerote";
  const moved = apres.some((p, i) => p !== avant[i] && avant.includes(p));
  if (moved) return "renumerote";
  const changed = avant.some((p, i) => p !== apres[i]);
  if (apres.length > avant.length) return "ajout";
  return changed ? "texte" : "identique";
}

/** Slug proposé d'un libellé : minuscules, sans accents, tirets. */
export function repereSlug(label: string): string {
  return stripAccents(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Le frontmatter écrit relu par le schéma : pour les tests et la validation avant envoi. */
export const parseRepere = (f: RepereForm) => RepereFrontmatter.safeParse(repereFrontmatter(f));

const GROUP_ORDER: ReperePart[] = ["force", "geste", "souplesse", "mesure"];
const GROUP_TITLE: Record<ReperePart, string> = {
  force: "Force",
  geste: "Gestes",
  souplesse: "Souplesse",
  mesure: "Mesures",
};

/** Tests rangés comme Mes tests au téléphone : parties dans l'ordre fixe, « En pause » à la fin. */
export function repereGroups(reperes: readonly Repere[]): { title: string; items: Repere[] }[] {
  const sorted = [...reperes].sort(
    (a, b) => a.order - b.order || a.label.localeCompare(b.label, "fr"),
  );
  const live = sorted.filter((r) => r.status !== "paused");
  const groups = GROUP_ORDER.map((part) => ({
    title: GROUP_TITLE[part],
    items: live.filter((r) => (r.part ?? "mesure") === part),
  }));
  groups.push({ title: "En pause", items: sorted.filter((r) => r.status === "paused") });
  return groups.filter((g) => g.items.length > 0);
}

/** Petites mentions d'une ligne de la liste : paliers, bilan de départ, rythme. */
export function repereMeta(r: Repere): string[] {
  const n = r.paliers.length;
  return [
    ...(hasPaliers(r.kind) ? [`${n} ${n > 1 ? "paliers" : "palier"}`] : []),
    ...(r.depart ? ["Bilan de départ"] : []),
    ...(r.every > 1 ? [`Tous les ${r.every} semaines`] : []),
  ];
}
