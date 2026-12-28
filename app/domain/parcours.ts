import { z } from "zod";

/** Seule note de `data/parcours/` : tous les parcours de footing, dans l'ordre affiché. */
export const PARCOURS_SLUG = "footing";

const Id = z.string().regex(/^[a-z0-9-]+$/, "id : a-z, 0-9, -");
const Km = z.number().positive().max(100, "distance : 100 km au plus");
const Point = z.tuple([z.number(), z.number()]);

export const Parcours = z
  .object({
    id: Id,
    nom: z.string().trim().min(1, "nom attendu"),
    km: Km,
    passages: z.array(z.string().trim().min(1)).default([]),
    /** Points du tracé, dans le repère de la carte s'il y en a une (y vers le bas). */
    trace: z.array(Point).min(2).optional(),
    /** Noms posés sur le tracé, chacun à l'un de ses points. */
    lieux: z
      .array(z.object({ nom: z.string(), point: z.number().int().min(0) }).strict())
      .optional(),
    /** Image rangée à côté de la note, jamais une carte en ligne : elle dirait où l'on habite. */
    carte: z
      .object({
        image: z.string().min(1),
        largeur: z.number().positive(),
        hauteur: z.number().positive(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    for (const [i, l] of (p.lieux ?? []).entries())
      if (l.point >= (p.trace?.length ?? 0))
        ctx.addIssue({ code: "custom", path: ["lieux", i], message: "point hors du tracé" });
    if (p.carte && !p.trace)
      ctx.addIssue({ code: "custom", path: ["carte"], message: "carte sans tracé" });
  });
export type Parcours = z.infer<typeof Parcours>;

export const ParcoursList = z
  .object({
    /** Déjà choisi à l'ouverture de la feuille du téléphone. */
    defaut: Id.optional(),
    /** Montrer la carte derrière le tracé. */
    fond: z.boolean().optional(),
    parcours: z.array(Parcours),
  })
  .strict()
  .superRefine((l, ctx) => {
    const ids = l.parcours.map((p) => p.id);
    const twin = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twin !== undefined)
      ctx.addIssue({ code: "custom", path: ["parcours"], message: `« ${twin} » en double` });
    if (l.defaut !== undefined && !ids.includes(l.defaut))
      ctx.addIssue({ code: "custom", path: ["defaut"], message: `« ${l.defaut} » introuvable` });
  });
export type ParcoursList = z.infer<typeof ParcoursList>;

/** « 6,34 km ». */
export const kmText = (km: number): string =>
  `${km.toLocaleString("fr-FR", { maximumFractionDigits: 2, useGrouping: false })} km`;

/** « 40 min · 6,34 km » ; vide si rien n'est noté. */
export const effortText = (e: { durationMin?: number; distanceKm?: number }): string =>
  [
    ...(e.durationMin !== undefined ? [`${e.durationMin} min`] : []),
    ...(e.distanceKm !== undefined ? [kmText(e.distanceKm)] : []),
  ].join(" · ");

/** Distance tapée (« 7,15 », « 7.15 km ») ; `null` si vide, `undefined` si ce n'en est pas une. */
export function readKm(text: string): number | null | undefined {
  const t = text.trim().replace(/\s*km$/i, "");
  if (!t) return null;
  if (!/^\d+([.,]\d+)?$/.test(t)) return undefined;
  const km = Math.round(Number(t.replace(",", ".")) * 100) / 100;
  return Km.safeParse(km).success ? km : undefined;
}

export const SEP = " → ";
/** « Maison → Pont → Maison », tapé avec des flèches, des virgules ou des retours à la ligne. */
export const readPassages = (text: string): string[] =>
  text
    .split(/→|->|,|\n/)
    .map((s) => s.trim())
    .filter(Boolean);

type Box = { x: number; y: number; w: number; h: number };
/** Cadre du tracé, avec sa marge, aux proportions `ratio` (largeur / hauteur). */
export function traceBox(trace: readonly (readonly [number, number])[], ratio: number): Box {
  const xs = trace.map((p) => p[0]);
  const ys = trace.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = Math.max(x1 - x0, (y1 - y0) * ratio, 1) * 1.2;
  const h = w / ratio;
  return { x: (x0 + x1 - w) / 2, y: (y0 + y1 - h) / 2, w, h };
}

const RAD = Math.PI / 180;
const MAX_POINTS = 200;
/** Tracé et distance d'un fichier GPX ; `null` s'il n'a pas deux points. */
export function readGpx(text: string): { trace: [number, number][]; km: number } | null {
  const attr = (tag: string, name: string) =>
    Number(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`).exec(tag)?.[1] ?? NaN);
  const read = (name: string) =>
    [...text.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))]
      .map(([tag]) => ({ lat: attr(tag, "lat"), lon: attr(tag, "lon") }))
      .filter((p) => Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180);
  const track = read("trkpt");
  const pts = track.length > 1 ? track : read("rtept");
  if (pts.length < 2) return null;
  let m = 0;
  for (const [i, b] of pts.entries()) {
    const a = pts[i - 1];
    if (!a) continue;
    const h =
      Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
      Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
    m += 2 * 6371008.8 * Math.asin(Math.sqrt(h));
  }
  const km = Math.round(m / 10) / 100;
  if (km <= 0) return null;
  const west = Math.min(...pts.map((p) => p.lon));
  const north = Math.max(...pts.map((p) => p.lat));
  const flat = Math.cos(north * RAD);
  const every = Math.ceil(pts.length / MAX_POINTS);
  // En mètres depuis le coin nord-ouest : la note ne garde aucune coordonnée du lieu.
  const trace = pts
    .filter((_, i) => i % every === 0 || i === pts.length - 1)
    .map((p): [number, number] => [
      Math.round((p.lon - west) * flat * 111195),
      Math.round((north - p.lat) * 111195),
    ]);
  return { trace, km };
}
