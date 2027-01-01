import { z } from "zod";
import { SAVOIR_PARTS } from "./savoir-sources.ts";

/** Liens de référence d'un exercice ou d'une séance (lot 22d) : trois au plus, choisis. */
export const REFS_MAX = 3;

const TARGET = new RegExp(
  `^(?:(?:exercice|seance):[a-z0-9]+(?:-[a-z0-9]+)*|source:[a-z0-9][a-z0-9-]*|savoir:(?:${SAVOIR_PARTS.join("|")})/[a-z0-9][a-z0-9-]*)$`,
);

/** Adresse http(s) lisible, sans identifiant de connexion dedans. */
export function isWebUrl(text: string): boolean {
  if (/\s/.test(text)) return false;
  try {
    const u = new URL(text);
    return /^https?:$/.test(u.protocol) && !!u.hostname && !u.username && !u.password;
  } catch {
    return false;
  }
}

const titre = z.string().trim().min(1, "titre à remplir").max(80, "80 caractères au plus");

export const WebRef = z
  .object({ titre, url: z.string().refine(isWebUrl, "adresse http(s) attendue") })
  .strict();
export type WebRef = z.infer<typeof WebRef>;

export const StudioRef = z
  .object({ titre, vers: z.string().regex(TARGET, "lien interne inconnu") })
  .strict();
export type StudioRef = z.infer<typeof StudioRef>;

export const Ref = z.union([WebRef, StudioRef], {
  error:
    "un titre, et soit `url` (http ou https), soit `vers` (exercice:, seance:, source:, savoir:)",
});
export type Ref = z.infer<typeof Ref>;

/** Même cible : deux titres différents n'en font pas deux liens. */
export const refKey = (r: Ref): string => ("url" in r ? r.url : r.vers);

export const Refs = z
  .array(Ref)
  .max(REFS_MAX, `${REFS_MAX} références au plus`)
  .refine((xs) => new Set(xs.map(refKey)).size === xs.length, "référence en double");

/** Liens web : les seuls qui partent au téléphone et dans une note publique. */
export const webRefs = (refs: readonly Ref[] | undefined): WebRef[] =>
  (refs ?? []).filter((r): r is WebRef => "url" in r);

export const sameRefs = (a: readonly Ref[] = [], b: readonly Ref[] = []): boolean =>
  a.length === b.length &&
  a.every((r, i) => refKey(r) === refKey(b[i]!) && r.titre.trim() === b[i]!.titre.trim());

export const TARGET_KINDS = ["exercice", "seance", "source", "savoir"] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

export function parseTarget(vers: string): { kind: TargetKind; id: string } | null {
  if (!TARGET.test(vers)) return null;
  const at = vers.indexOf(":");
  return { kind: vers.slice(0, at) as TargetKind, id: vers.slice(at + 1) };
}

/** Source lue : `exercices` = les gestes du catalogue que sa fiche reconnaît. */
export type RefSource = { id: string; titre: string; url?: string; exercices: string[] };
/** Ce qu'un lien interne peut viser en plus du catalogue et des séances. */
export type RefTargets = { sources: RefSource[]; savoir: { note: string; titre: string }[] };

/** « medical/temps-assis-pauses » → « Temps assis pauses » (les notes de savoir n'ont pas de titre). */
export const savoirTitle = (note: string): string => {
  const name = note.slice(note.lastIndexOf("/") + 1).replace(/-/g, " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
};
