import { isBilan } from "./bilan.ts";
import type { Bundle } from "./bundle.ts";
import { heldExtraText, heldWeek, heldWeekText } from "./held.ts";
import type { JournalEntry } from "./journal.ts";
import { newPalier, repereView } from "./reperes.ts";

/**
 * Fin de séance (lot 15) : ce que dit l'écran de fête. Des faits et une phrase, jamais un score,
 * une série ni une comparaison.
 */
type Phrase = { text: string; author?: string };

/** Mots simples et citations (domaine public, vérifiées dans le texte) : une sur deux ou presque. */
const PHRASES: readonly Phrase[] = [
  { text: "Belle séance." },
  { text: "Patience et longueur de temps font plus que force ni que rage.", author: "La Fontaine" },
  { text: "C'est dans la poche." },
  { text: "Un voyage de mille lis a commencé par un pas.", author: "Lao-tseu" },
  { text: "Ça, c'est fait." },
  { text: "Mon esprit ne va, si les jambes ne l'agitent.", author: "Montaigne" },
  { text: "Bien joué." },
  { text: "Le chemin se fait en marchant.", author: "Antonio Machado" },
  { text: "Voilà, c'est posé." },
  { text: "Hâtez-vous lentement.", author: "Boileau" },
  { text: "Ton corps te dit merci." },
  { text: "Un pas de plus." },
];

/** La phrase du jour : la même si on rouvre, une autre demain. */
export function celebratePhrase(date: string): Phrase {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return PHRASES[((day % PHRASES.length) + PHRASES.length) % PHRASES.length]!;
}

export type Celebration = {
  phrase: string;
  /** Auteur, si la phrase est une citation. */
  author?: string;
  title: string;
  facts: string[];
};

/** Faits de l'entrée : durée et exercices faits, puis les jours tenus de la semaine. */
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
  const facts: string[] = [];
  let title: string;
  if (e.kind === "seance") {
    const seance = a.bundle?.seances.find((s) => s.slug === e.seance);
    // Un bilan dit ce qui a changé, sans fête.
    if (seance && isBilan(seance)) return null;
    title = seance?.title ?? e.seance;
    const done = e.steps.filter((s) => s.state !== "skipped").length;
    const minutes = e.status === "declared" ? 0 : Math.round(e.durationSec / 60);
    const line = [
      ...(minutes > 0 ? [`${minutes} min`] : []),
      ...(done > 0 ? [`${done} ${done > 1 ? "exercices" : "exercice"}`] : []),
    ].join(" · ");
    if (line) facts.push(line);
  } else {
    title = e.label;
    if (e.durationMin !== undefined) facts.push(`${e.durationMin} min`);
  }
  const week = heldWeek({ bundle: a.bundle, entries: a.entries, date: a.today, today: a.today });
  const extra = week.planned === null ? null : heldExtraText(week);
  const heldLine = week.held > 0 ? `${heldWeekText(week)} cette semaine` : null;
  const line = [heldLine, extra].filter(Boolean).join(". ");
  if (line) facts.push(line);
  const { text, author } = celebratePhrase(e.date);
  return { phrase: text, ...(author !== undefined && { author }), title, facts };
}
