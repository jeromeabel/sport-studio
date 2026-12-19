/**
 * Renumérotation des paliers d'un repère (lot 19f) : jamais silencieuse. La table est ancien rang →
 * nouveau rang (rangs 1-based), construite par libellé. Un relevé n'est remappé que si son `text`
 * est le libellé de l'ancien rang ; sinon il reste tel quel, jamais deviné.
 */

export type RenumberMap = Record<number, number>;

/** Table des rangs qui bougent ; `null` si `apres` n'est pas une permutation de `avant`. */
export function renumberMap(
  avant: readonly string[],
  apres: readonly string[],
): RenumberMap | null {
  if (avant.length !== apres.length) return null;
  if (new Set(avant).size !== avant.length || new Set(apres).size !== apres.length) return null;
  const map: RenumberMap = {};
  for (const [i, label] of avant.entries()) {
    const j = apres.indexOf(label);
    if (j < 0) return null;
    if (j !== i) map[i + 1] = j + 1;
  }
  return map;
}

/**
 * Relevé remappé si son texte est le libellé de l'ancien rang ; la même référence sinon.
 * Noté par côté : chaque côté suit la table, le niveau retenu reste celui du moins haut des deux.
 */
export function applyRenumber<
  T extends { value: number; text: string; sides?: { left: number; right: number } },
>(releve: T, map: RenumberMap, avant: readonly string[]): T {
  if (releve.sides) {
    const { left, right } = releve.sides;
    if (releve.value > 0 && avant[releve.value - 1] !== releve.text) return releve;
    const sides = { left: map[left] ?? left, right: map[right] ?? right };
    if (sides.left === left && sides.right === right) return releve;
    const value = Math.min(sides.left, sides.right);
    const old = value === sides.left ? left : right;
    return { ...releve, sides, value, text: value > 0 ? avant[old - 1]! : releve.text };
  }
  if (releve.value < 1) return releve;
  const to = map[releve.value];
  if (to === undefined || avant[releve.value - 1] !== releve.text) return releve;
  return { ...releve, value: to };
}

/** `debut` (version proposée d'abord) suit la même table. */
export function applyRenumberDebut(
  debut: number | undefined,
  map: RenumberMap,
): number | undefined {
  if (debut === undefined) return undefined;
  return map[debut] ?? debut;
}

/** Un repère à paliers, vu par l'import : ses libellés actuels et ses révisions. */
export type RenumberRepere = {
  slug: string;
  kind: string;
  paliers?: readonly string[];
  renumbers?: readonly { id: string; avant: readonly string[] }[];
};

/** Clé d'une révision appliquée : une par repère et par `id`. */
export const renumberKey = (slug: string, id: string) => `${slug}/${id}`;

/**
 * Applique aux relevés les révisions pas encore appliquées. Les relevés dont le texte ne colle pas
 * restent tels quels. Rend les relevés changés (seuls) et les clés à marquer appliquées.
 */
export function renumberJournal<
  E extends { kind: string; repere?: string; value?: number; text?: string },
>(
  entries: readonly E[],
  reperes: readonly RenumberRepere[],
  applied: ReadonlySet<string>,
): { changed: E[]; keys: string[] } {
  const keys: string[] = [];
  let current = [...entries];
  const touched = new Set<E>();
  for (const r of reperes) {
    if (r.kind !== "palier" || !r.paliers) continue;
    // Les révisions se jouent dans l'ordre du fichier : chacune part de l'ordre qu'elle décrit.
    for (const rev of r.renumbers ?? []) {
      const key = renumberKey(r.slug, rev.id);
      if (applied.has(key)) continue;
      keys.push(key);
      const map = renumberMap(rev.avant, r.paliers);
      if (!map) continue;
      current = current.map((e) => {
        if (e.kind !== "releve" || e.repere !== r.slug) return e;
        const next = applyRenumber(e as E & { value: number; text: string }, map, rev.avant);
        if (next === e) return e;
        touched.delete(e);
        touched.add(next);
        return next;
      });
    }
  }
  return { changed: current.filter((e) => touched.has(e)), keys };
}
