import { z } from "zod";
import { parseNote } from "./note.ts";
import { SourceError, type SourceEtat, type SourceFrontmatter } from "./source.ts";

export const FICHE_STATUTS = ["nouveau", "doublon", "enrichit", "ajoute", "refuse"] as const;

const SLUG_REQUIS = new Set<string>(["doublon", "enrichit", "ajoute"]);

export const FicheFrontmatterSchema = z
  .object({
    source: z.string().min(1),
    exercices: z.array(
      z
        .object({
          nom: z.string().min(1),
          nom_origine: z.string().min(1).optional(),
          statut: z.enum(FICHE_STATUTS),
          /** Requis si doublon, enrichit ou ajoute. */
          slug: z.string().min(1).optional(),
          image_a_faire: z.boolean().optional(),
        })
        .strict()
        .refine((e) => !SLUG_REQUIS.has(e.statut) || e.slug !== undefined, {
          message: "slug requis pour doublon, enrichit et ajoute",
          path: ["slug"],
        }),
    ),
  })
  .strict();

export type FicheFrontmatter = z.infer<typeof FicheFrontmatterSchema>;

export function parseFiche(text: string): FicheFrontmatter {
  const { data } = parseNote(text);
  const result = FicheFrontmatterSchema.safeParse(data);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.join(".") || "fiche"} : ${i.message}`)
      .join(" ; ");
    throw new SourceError(`fiche invalide : ${detail}`);
  }
  return result.data;
}

export type IndexRow = {
  source: SourceFrontmatter;
  fiche?: FicheFrontmatter;
  ficheErreur?: string;
};

/** Une source dont le `source.md` est illisible : seule sa ligne d'erreur est montrée. */
export type InvalidSourceRow = { id: string; erreur: string };

const cell = (text: string): string => text.replace(/\s+/g, " ").replace(/\|/g, "\\|");

/** Lien wiki vers `<id>/source`, ou id en code si `|`, `[`, `]`, `#` ou `^` le casseraient. */
const sourceLink = (id: string): string =>
  /[|[\]#^]/.test(id) ? `\`${cell(id)}/source\`` : `[[${id}/source]]`;

const ETAT_LABEL = { brute: "brute", lue: "lue", triee: "triée" } as const;

const plural = (n: number, singulier: string, pluriel: string): string =>
  `${n} ${n > 1 ? pluriel : singulier}`;

const countStatut = (f: FicheFrontmatter, s: string): number =>
  f.exercices.filter((e) => e.statut === s).length;

function renderRow({ source, fiche, ficheErreur }: IndexRow): string {
  const head = `| ${sourceLink(source.id)} | ${source.genre} | ${ETAT_LABEL[source.etat]} |`;
  if (ficheErreur !== undefined) {
    return `${head} — | — | — | — | fiche invalide : ${cell(ficheErreur)} |`;
  }
  if (!fiche) return `${head} — | — | — | — | — |`;
  const cells = [
    fiche.exercices.length,
    countStatut(fiche, "nouveau"),
    countStatut(fiche, "doublon"),
    countStatut(fiche, "ajoute"),
    fiche.exercices.filter((e) => e.image_a_faire === true).length,
  ];
  return `${head} ${cells.join(" | ")} |`;
}

/** Tableau Markdown des sources, trié par date d'ajout puis id, avec les totaux en tête. */
export function renderIndex(rows: IndexRow[], invalides: InvalidSourceRow[] = []): string {
  const sorted = [...rows].sort(
    (a, b) =>
      a.source.ajoutee.localeCompare(b.source.ajoutee) || a.source.id.localeCompare(b.source.id),
  );
  const par = (e: SourceEtat): number => sorted.filter((r) => r.source.etat === e).length;
  const ajoutes = sorted.reduce((n, r) => n + (r.fiche ? countStatut(r.fiche, "ajoute") : 0), 0);
  const images = sorted.reduce(
    (n, r) => n + (r.fiche?.exercices.filter((e) => e.image_a_faire === true).length ?? 0),
    0,
  );
  const totaux = [
    plural(sorted.length, "source", "sources"),
    plural(par("brute"), "brute", "brutes"),
    plural(par("lue"), "lue", "lues"),
    plural(par("triee"), "triée", "triées"),
    plural(ajoutes, "ajouté", "ajoutés"),
    plural(images, "image à faire", "images à faire"),
  ].join(" · ");
  return [
    "# Sources",
    "",
    totaux,
    "",
    "| source | genre | état | repérés | nouveaux | doublons | ajoutés | images à faire |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...sorted.map(renderRow),
    ...invalides.map(
      (i) =>
        `| ${sourceLink(i.id)} | — | — | — | — | — | — | source invalide : ${cell(i.erreur)} |`,
    ),
    "",
  ].join("\n");
}
