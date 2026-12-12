import type { Bundle } from "./bundle.ts";
import { heldCounts } from "./held.ts";
import type { JournalEntry } from "./journal.ts";
import { newPalier, repereView } from "./reperes.ts";

/**
 * Fin de séance (lot 15) : ce que dit l'écran de fête. Des faits et une phrase, jamais un score,
 * une série ni une comparaison.
 */
const PHRASES = [
  "Belle séance.",
  "C'est dans la poche.",
  "Ça, c'est fait.",
  "Bien joué.",
  "Voilà, c'est posé.",
  "Ton corps te dit merci.",
  "Un pas de plus.",
] as const;

/** La phrase du jour : la même si on rouvre, une autre demain. */
export function celebratePhrase(date: string): string {
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return PHRASES[((day % PHRASES.length) + PHRASES.length) % PHRASES.length]!;
}

export type Celebration = { phrase: string; title: string; facts: string[] };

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
    title = a.bundle?.seances.find((s) => s.slug === e.seance)?.title ?? e.seance;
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
  const { week } = heldCounts({ bundle: a.bundle, entries: a.entries, today: a.today });
  if (week > 0) facts.push(`${week} ${week > 1 ? "jours tenus" : "jour tenu"} cette semaine`);
  return { phrase: celebratePhrase(e.date), title, facts };
}
