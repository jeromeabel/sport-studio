import { usedBy } from "../../domain/studio";
import type { Studio } from "../../domain/studio";

export type PhoneTarget =
  | { kind: "seance"; slug: string }
  | { kind: "jour"; date: string }
  | { kind: "exercice"; slug: string }
  | { kind: "accueil" };

/** Chemin de la PWA (sans base) pour « Ouvrir dans l'appli ». */
export function phoneRoute(studio: Studio, target: PhoneTarget): string {
  switch (target.kind) {
    case "seance":
      return `/seance/${target.slug}`;
    case "jour":
      return `/jour/${target.date}`;
    case "exercice": {
      const first = usedBy(studio, target.slug)
        .map((slug) => studio.seances.find((s) => s.slug === slug))
        .filter((s) => s !== undefined)
        .sort((a, b) => a.title.localeCompare(b.title, "fr"))[0];
      return first ? `/seance/${first.slug}` : "/";
    }
    case "accueil":
      return "/";
  }
}

/** Lien « Ouvrir dans l'appli » : la PWA route par `#` (historique « hash »), sous la base de Vite. */
export const phoneHref = (studio: Studio | null, target: PhoneTarget): string =>
  `${import.meta.env.BASE_URL}#${studio ? phoneRoute(studio, target) : "/"}`;
