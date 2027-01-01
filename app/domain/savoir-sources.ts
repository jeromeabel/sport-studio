/** Dossiers de `data/savoir/` : seule liste, tout le reste en dérive. */
export const SAVOIR_PARTS = ["sport", "medical", "nutrition"] as const;
export type SavoirPart = (typeof SAVOIR_PARTS)[number];

/**
 * Liste blanche des sources de savoir (`origine: web`). La liste fait foi : le skill `savoir` la
 * lit, `coach:check` la vérifie.
 */
export type WhitelistKind =
  "sante-publique" | "societe-savante" | "synthese" | "etude" | "communaute";
/** `path` : préfixe de chemin exigé, pour ne pas ouvrir tout un site. */
export type WhitelistEntry = { domain: string; name: string; kind: WhitelistKind; path?: string };

export const SAVOIR_WHITELIST: readonly WhitelistEntry[] = [
  { domain: "has-sante.fr", name: "Haute Autorité de santé (HAS)", kind: "sante-publique" },
  { domain: "inserm.fr", name: "Inserm", kind: "sante-publique" },
  { domain: "ameli.fr", name: "Assurance maladie (ameli)", kind: "sante-publique" },
  { domain: "santepubliquefrance.fr", name: "Santé publique France", kind: "sante-publique" },
  {
    domain: "mangerbouger.fr",
    name: "Manger Bouger (Santé publique France)",
    kind: "sante-publique",
  },
  { domain: "anses.fr", name: "Anses", kind: "sante-publique" },
  {
    domain: "efsa.europa.eu",
    name: "Autorité européenne de sécurité des aliments (EFSA)",
    kind: "sante-publique",
  },
  { domain: "sante.fr", name: "Santé.fr", kind: "sante-publique" },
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
  {
    domain: "nsca.com",
    name: "National Strength and Conditioning Association (NSCA)",
    kind: "societe-savante",
  },
  { domain: "pubmed.ncbi.nlm.nih.gov", name: "PubMed", kind: "etude" },
  { domain: "gmb.io", name: "GMB Fitness", kind: "communaute" },
  {
    domain: "reddit.com",
    name: "r/bodyweightfitness",
    kind: "communaute",
    path: "/r/bodyweightfitness",
  },
];

/** Genre de la source si l'URL est en https, sur un domaine de la liste (ou un sous-domaine) et sous le `path` exigé ; sinon `null`. */
export function whitelistKindOf(url: string): WhitelistKind | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname;
  const entry = SAVOIR_WHITELIST.find(
    (e) =>
      (host === e.domain || host.endsWith(`.${e.domain}`)) &&
      (e.path === undefined || u.pathname === e.path || u.pathname.startsWith(`${e.path}/`)),
  );
  return entry?.kind ?? null;
}

export function isWhitelistedUrl(url: string): boolean {
  return whitelistKindOf(url) !== null;
}
