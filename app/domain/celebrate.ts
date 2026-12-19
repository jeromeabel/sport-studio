import { isBilan } from "./bilan.ts";
import type { Bundle } from "./bundle.ts";
import type { JournalEntry } from "./journal.ts";
import { newPalier, repereView } from "./reperes.ts";

/**
 * Fin de séance (lots 15, 20) : « Bravo », et une citation un jour sur deux. Jamais un score, une
 * série ni une comparaison ; les chiffres se lisent dans Progrès.
 */
export type Quote = { text: string; author: string };

/** Citations du domaine public, vérifiées dans le texte. */
const QUOTES: readonly Quote[] = [
  { text: "Patience et longueur de temps font plus que force ni que rage.", author: "La Fontaine" },
  { text: "Un voyage de mille lis a commencé par un pas.", author: "Lao-tseu" },
  { text: "Mon esprit ne va, si les jambes ne l'agitent.", author: "Montaigne" },
  { text: "Le chemin se fait en marchant.", author: "Antonio Machado" },
  { text: "Hâtez-vous lentement.", author: "Boileau" },
];

/** Citation du jour, un jour sur deux : la même si on rouvre ; `null` les autres jours. */
export function celebrateQuote(date: string): Quote | null {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return day % 2 === 0 ? null : QUOTES[Math.floor(day / 2) % QUOTES.length]!;
}

export type Celebration = {
  phrase: string;
  quote?: Quote;
  title: string;
  /** Palier atteint et le suivant ; vide pour une séance ou une activité. */
  facts: string[];
};

/** Ce que l'écran de fin montre pour une entrée ; `null` : pas de fête. */
export function celebrationOf(a: {
  bundle: Bundle | null;
  entries: JournalEntry[];
  id: string;
  today: string;
}): Celebration | null {
  const e = a.entries.find((x) => x.id === a.id);
  if (e?.kind === "releve") {
    // Repère (lot 15) : la fête seulement pour un nouveau palier.
    const repere = a.bundle?.reperes?.find((r) => r.slug === e.repere);
    const palier = repere && newPalier(repere, a.entries, e.id);
    if (!repere || !palier) return null;
    const { next } = repereView(repere, a.entries, a.today);
    return {
      phrase: "Nouveau palier !",
      title: e.label,
      facts: [palier, ...(next ? [`Ensuite : ${next}`] : ["Tout le chemin est fait."])],
    };
  }
  if (e?.kind !== "seance" && e?.kind !== "activity") return null;
  const seance =
    e.kind === "seance" ? a.bundle?.seances.find((s) => s.slug === e.seance) : undefined;
  // Un bilan dit ce qui a changé, sans fête.
  if (seance && isBilan(seance)) return null;
  const title = e.kind === "seance" ? (seance?.title ?? e.seance) : e.label;
  const quote = celebrateQuote(e.date);
  return { phrase: "Bravo", ...(quote && { quote }), title, facts: [] };
}
