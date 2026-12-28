/** Ce que montre le volet de la page Profil. */
export type ProfilPane =
  | { kind: "toi" | "poids" | "rdv" | "materiel" }
  | { kind: "endroit"; id: string }
  /** Note d'un endroit, par son rang dans la fiche. */
  | { kind: "note"; endroit: string; index: number }
  | { kind: "avis"; id: string; write?: boolean }
  | { kind: "moment"; index: number };
export const paneId = (p: ProfilPane): string =>
  p.kind === "endroit" || p.kind === "avis"
    ? `${p.kind}:${p.id}`
    : p.kind === "moment"
      ? `moment:${p.index}`
      : p.kind === "note"
        ? `note:${p.endroit}:${p.index}`
        : p.kind;
