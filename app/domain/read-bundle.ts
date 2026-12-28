import { strFromU8, unzipSync } from "fflate";
import { BUNDLE_FILES, BUNDLE_FORMAT, BundleSchema, type Bundle } from "./bundle.ts";
import { formatZodError } from "./schema.ts";
import { programmeWeek } from "./week.ts";

export type ReadResult =
  | { ok: true; bundle: Bundle; postures: Record<string, Uint8Array> }
  | { ok: false; errors: string[] };

const FIELDS = ["manifest", "exos", "seances", "programme", "conseils"] as const;

/** Lit un bundle.zip : valide chaque fichier séparément, les messages nomment le fichier. */
export function readBundle(zip: Uint8Array): ReadResult {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip);
  } catch {
    return { ok: false, errors: ["fichier illisible : ce n'est pas un zip"] };
  }

  const errors: string[] = [];
  const parsed: Record<string, unknown> = {};
  for (const field of FIELDS) {
    const name = BUNDLE_FILES[field];
    const bytes = files[name];
    if (!bytes) {
      errors.push(`${name} : absent du fichier`);
      continue;
    }
    try {
      parsed[field] = JSON.parse(strFromU8(bytes));
    } catch {
      errors.push(`${name} : JSON invalide`);
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const format = (parsed.manifest as { format?: unknown } | null)?.format;
  if (format !== undefined && format !== 1 && format !== BUNDLE_FORMAT) {
    return {
      ok: false,
      errors: [
        `format de fichier ${String(format)} non pris en charge (attendu : ${BUNDLE_FORMAT})`,
      ],
    };
  }

  // Chaque fichier est validé séparément (messages par fichier) ; le bundle est bâti avec la
  // sortie de zod : défauts appliqués (`equipment: []`), clés inconnues retirées.
  if (format === 1) parsed.conseils = [];
  const out: Record<string, unknown> = {};
  for (const field of FIELDS) {
    const r = BundleSchema.shape[field].safeParse(parsed[field]);
    if (r.success) out[field] = r.data;
    else errors.push(...formatZodError(BUNDLE_FILES[field], r.error));
  }
  // Facultatif (lot 15) : absent d'un bundle plus ancien ou d'un studio sans repère.
  const reperes = files[BUNDLE_FILES.reperes];
  if (reperes) {
    try {
      const r = BundleSchema.shape.reperes.safeParse(JSON.parse(strFromU8(reperes)));
      if (r.success) out.reperes = r.data;
      else errors.push(...formatZodError(BUNDLE_FILES.reperes, r.error));
    } catch {
      errors.push(`${BUNDLE_FILES.reperes} : JSON invalide`);
    }
  }
  const reponses = files[BUNDLE_FILES.reponses];
  if (reponses) {
    try {
      const r = BundleSchema.shape.reponses.safeParse(JSON.parse(strFromU8(reponses)));
      if (r.success) out.reponses = r.data;
      else errors.push(...formatZodError(BUNDLE_FILES.reponses, r.error));
    } catch {
      errors.push(`${BUNDLE_FILES.reponses} : JSON invalide`);
    }
  }
  const parcours = files[BUNDLE_FILES.parcours];
  if (parcours) {
    try {
      const r = BundleSchema.shape.parcours.safeParse(JSON.parse(strFromU8(parcours)));
      if (r.success) out.parcours = r.data;
      else errors.push(...formatZodError(BUNDLE_FILES.parcours, r.error));
    } catch {
      errors.push(`${BUNDLE_FILES.parcours} : JSON invalide`);
    }
  }
  const endroits = files[BUNDLE_FILES.endroits];
  if (endroits) {
    try {
      const r = BundleSchema.shape.endroits.safeParse(JSON.parse(strFromU8(endroits)));
      if (r.success) out.endroits = r.data;
      else errors.push(...formatZodError(BUNDLE_FILES.endroits, r.error));
    } catch {
      errors.push(`${BUNDLE_FILES.endroits} : JSON invalide`);
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  const bundle = out as Bundle;

  const postures: Record<string, Uint8Array> = {};
  const images = [
    ...bundle.exos.flatMap((e) => e.postures.map((p) => p.image)),
    ...(bundle.reperes ?? []).flatMap((r) => r.images ?? []).filter((i): i is string => i !== null),
    ...(bundle.parcours?.parcours ?? []).flatMap((p) => (p.carte ? [p.carte.image] : [])),
  ];
  for (const path of new Set(images)) {
    const bytes = files[path];
    if (!bytes) errors.push(`${path} : image absente du fichier`);
    else postures[path] = bytes;
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, bundle, postures };
}

export type BundleSummary = {
  exos: number;
  seances: number;
  programme: { name: string; start: string; weeks: number; week: number } | null;
  compiledAt: string;
  text: string;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** Ce que l'écran Données affiche d'un fichier de séances ; `today` situe la semaine du programme. */
export function summarize(bundle: Bundle, today: string): BundleSummary {
  const p = bundle.programme;
  const programme = p
    ? { name: p.name, start: p.start, weeks: p.weeks, week: programmeWeek(p, today).week }
    : null;
  const counts = `${plural(bundle.exos.length, "exercice")}, ${plural(bundle.seances.length, "séance")}`;
  const text = programme
    ? `${counts}, programme « ${programme.name} » (semaine ${programme.week}/${programme.weeks})`
    : `${counts}, aucun programme`;
  return {
    exos: bundle.exos.length,
    seances: bundle.seances.length,
    programme,
    compiledAt: bundle.manifest.compiledAt,
    text,
  };
}
