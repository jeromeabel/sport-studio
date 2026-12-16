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

/** Relevé remappé si son texte est le libellé de l'ancien rang ; la même référence sinon. */
export function applyRenumber<T extends { value: number; text: string }>(
  releve: T,
  map: RenumberMap,
  avant: readonly string[],
): T {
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
