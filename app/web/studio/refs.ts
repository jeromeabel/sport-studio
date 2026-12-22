import type { RouteLocationRaw } from "vue-router";
import { isWebUrl, parseTarget, refKey, type Ref, type RefTargets } from "../../domain/refs";
import type { Studio } from "../../domain/studio";
import { stripAccents } from "./text";

export type RefContext = { studio: Studio; cibles: RefTargets; root: string };

/** Où mène un lien : page web, note Obsidian ou écran du studio ; `null` = cible disparue. */
export type RefLink = {
  key: string;
  titre: string;
  /** Petite ligne : site, ou nature du lien interne. */
  sub: string;
  href?: string;
  to?: RouteLocationRaw;
  /** Fiche à ouvrir dans la colonne de droite. */
  exercise?: string;
  missing: boolean;
};

const host = (url: string): string => new URL(url).hostname.replace(/^www\./, "");
const obsidian = (root: string, path: string): string =>
  `obsidian://open?path=${encodeURIComponent(`${root}/${path}`)}`;

export function refLink(r: Ref, ctx: RefContext): RefLink {
  const base = { key: refKey(r), titre: r.titre, missing: false };
  if ("url" in r) return { ...base, sub: host(r.url), href: r.url };
  const target = parseTarget(r.vers);
  const gone = (sub: string): RefLink => ({ ...base, sub: `${sub} introuvable`, missing: true });
  switch (target?.kind) {
    case "exercice":
      return ctx.studio.exercises.some((e) => e.slug === target.id)
        ? {
            ...base,
            sub: "Exercice",
            exercise: target.id,
            to: { name: "studio-exercise", params: { slug: target.id } },
          }
        : gone("Exercice");
    case "seance":
      return ctx.studio.seances.some((s) => s.slug === target.id)
        ? { ...base, sub: "Séance", to: { name: "studio-seance", params: { slug: target.id } } }
        : gone("Séance");
    case "source": {
      const s = ctx.cibles.sources.find((x) => x.id === target.id);
      if (!s) return gone("Source");
      return s.url && isWebUrl(s.url)
        ? { ...base, sub: host(s.url), href: s.url }
        : { ...base, sub: "Source", href: obsidian(ctx.root, `data/sources/${s.id}/source.md`) };
    }
    case "savoir":
      return ctx.cibles.savoir.some((n) => n.note === target.id)
        ? { ...base, sub: "Savoir", href: obsidian(ctx.root, `data/savoir/${target.id}.md`) }
        : gone("Note de savoir");
    default:
      return gone("Lien");
  }
}

export type RefChoice = { ref: Ref; sub: string };

/** Une source avec adresse devient un lien web : lui seul s'ouvre aussi au téléphone. */
const sourceRef = (s: RefTargets["sources"][number]): Ref => {
  const titre = s.titre.trim().slice(0, 80);
  return s.url && isWebUrl(s.url) ? { titre, url: s.url } : { titre, vers: `source:${s.id}` };
};

const norm = (s: string): string => stripAccents(s).toLowerCase();

/**
 * Propositions du champ de recherche. Vide : les sources dont la fiche reconnaît cet exercice.
 * Ni la note elle-même, ni un lien déjà là ; `webOnly` (note publique) : liens web seulement.
 */
export function refChoices(
  query: string,
  ctx: RefContext,
  o: { refs: readonly Ref[]; self?: string; webOnly?: boolean; max?: number },
): RefChoice[] {
  const q = norm(query.trim());
  const taken = new Set([...o.refs.map(refKey), ...(o.self ? [o.self] : [])]);
  const own = o.self?.startsWith("exercice:") ? o.self.slice("exercice:".length) : null;
  const sources = ctx.cibles.sources
    .filter((s) => q !== "" || (own !== null && s.exercices.includes(own)))
    .map((s): RefChoice => ({ ref: sourceRef(s), sub: s.url ? "Source · web" : "Source" }));
  const others: RefChoice[] =
    q === ""
      ? []
      : [
          ...ctx.studio.exercises.map((e) => ({
            ref: { titre: e.name.slice(0, 80), vers: `exercice:${e.slug}` },
            sub: "Exercice",
          })),
          ...ctx.studio.seances.map((s) => ({
            ref: { titre: s.title.slice(0, 80), vers: `seance:${s.slug}` },
            sub: "Séance",
          })),
          ...ctx.cibles.savoir.map((n) => ({
            ref: { titre: n.titre.slice(0, 80), vers: `savoir:${n.note}` },
            sub: "Savoir",
          })),
        ];
  return [...sources, ...others]
    .filter(
      ({ ref }) =>
        !taken.has(refKey(ref)) &&
        (!o.webOnly || "url" in ref) &&
        (q === "" || norm(ref.titre).includes(q)),
    )
    .slice(0, o.max ?? 8);
}
