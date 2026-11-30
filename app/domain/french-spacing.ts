/** Affichage seulement : espace insécable avant « : ; ! ? » (évite un deux-points seul en début de ligne). */
export const frenchSpacing = (s: string): string => s.replace(/ ([:;!?])/g, " $1");
