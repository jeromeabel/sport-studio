/**
 * Table de correspondance Figma ↔ code (`design/figma-map.json`) : écrans (route, capture de
 * `pnpm captures --demo`, cadre Figma par thème) et composants (fichier Vue ↔ composant Figma).
 * La clé du fichier Figma n'y figure jamais : elle se lit dans `data/figma.json` (gitignoré).
 */
import { z } from "zod";

const nodeId = z.string().regex(/^\d+:\d+$/, "identifiant de nœud Figma attendu (`12:34`)");

export const FigmaMap = z
  .object({
    /** Pages du fichier Figma, par rôle. */
    pages: z.record(z.string(), nodeId),
    screens: z.array(
      z
        .object({
          name: z.string().min(1),
          /** Route de l'appli (`/jour/:date` : la capture dit laquelle). */
          route: z.string().startsWith("/"),
          /** Nom de la capture, sans le numéro d'ordre ni l'extension (`accueil-avant`). */
          capture: z.string().regex(/^[a-z0-9-]+$/),
          figma: z.object({ sombre: nodeId, clair: nodeId }).strict(),
          /** `livré` : le code fait foi. `essai` : en cours de dessin, Figma fait foi. */
          status: z.enum(["livré", "essai"]),
          note: z.string().optional(),
        })
        .strict(),
    ),
    components: z.array(
      z
        .object({
          figma: z
            .object({ name: z.string().min(1), node: nodeId, page: z.string().min(1) })
            .strict(),
          /** Chemin du composant Vue depuis la racine, ou `null` s'il n'existe pas (encore). */
          vue: z.string().endsWith(".vue").nullable(),
          status: z.enum(["livré", "essai"]),
          note: z.string().optional(),
        })
        .strict()
        .refine((c) => c.vue !== null || c.note !== undefined, {
          message: "un composant sans fichier Vue porte une note qui dit pourquoi",
        }),
    ),
  })
  .strict();
export type FigmaMap = z.infer<typeof FigmaMap>;

/** Doublons d'identifiants de nœud (un nœud Figma = une seule ligne de la table). */
export function duplicateNodes(map: FigmaMap): string[] {
  const ids = [
    ...map.screens.flatMap((s) => [s.figma.sombre, s.figma.clair]),
    ...map.components.map((c) => c.figma.node),
  ];
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}
