/**
 * Liste blanche des sources de savoir (`origine: web`). La liste fait foi : le skill `savoir` la
 * lit, `coach:check` la vérifie.
 */
export type WhitelistKind = "sante-publique" | "societe-savante" | "synthese";
export type WhitelistEntry = { domain: string; name: string; kind: WhitelistKind };

export const SAVOIR_WHITELIST: readonly WhitelistEntry[] = [
  { domain: "has-sante.fr", name: "Haute Autorité de santé (HAS)", kind: "sante-publique" },
  { domain: "inserm.fr", name: "Inserm", kind: "sante-publique" },
  { domain: "ameli.fr", name: "Assurance maladie (ameli)", kind: "sante-publique" },
  { domain: "santepubliquefrance.fr", name: "Santé publique France", kind: "sante-publique" },
  { domain: "who.int", name: "Organisation mondiale de la santé (OMS)", kind: "sante-publique" },
  { domain: "nhs.uk", name: "National Health Service (NHS)", kind: "sante-publique" },
  {
    domain: "acsm.org",
    name: "American College of Sports Medicine (ACSM)",
    kind: "societe-savante",
  },
  { domain: "sfphysio.fr", name: "Société française de physiothérapie", kind: "societe-savante" },
  { domain: "ordremk.fr", name: "Ordre des masseurs-kinésithérapeutes", kind: "societe-savante" },
  { domain: "cochrane.org", name: "Cochrane", kind: "synthese" },
  { domain: "cochranelibrary.com", name: "Cochrane Library", kind: "synthese" },
  { domain: "bjsm.bmj.com", name: "British Journal of Sports Medicine (BJSM)", kind: "synthese" },
  {
    domain: "jospt.org",
    name: "Journal of Orthopaedic & Sports Physical Therapy (JOSPT)",
    kind: "synthese",
  },
];

/** true si l'URL est en https et son hôte est un domaine de la liste ou un de ses sous-domaines. */
export function isWhitelistedUrl(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname;
  return SAVOIR_WHITELIST.some((e) => host === e.domain || host.endsWith(`.${e.domain}`));
}
