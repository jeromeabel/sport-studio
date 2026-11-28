import type { SeanceEntry } from "./journal.ts";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** « 24 min · 10 étapes faites · 2 passées » : des faits, sans jugement. */
export function sessionFacts(entry: Pick<SeanceEntry, "durationSec" | "steps">): string {
  const done = entry.steps.filter((s) => s.state === "done").length;
  const skipped = entry.steps.length - done;
  const minutes = Math.round(entry.durationSec / 60);
  return [
    minutes < 1 ? "moins d'1 min" : `${minutes} min`,
    plural(done, "étape faite", "étapes faites"),
    skipped > 0 ? plural(skipped, "passée", "passées") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Au-delà de 3 : une ligne neutre, ni conseil ni cause. */
export const painLine = (pain: number): string | null =>
  pain > 3 ? `Douleur notée : ${pain}/10.` : null;
