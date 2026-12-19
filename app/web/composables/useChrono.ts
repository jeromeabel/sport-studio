import { getCurrentScope, onScopeDispose, ref } from "vue";
import { chronoAt, type ChronoAt } from "../../domain/chrono";

type Signals = { tick: () => void; start: () => void; signal: () => void };

/**
 * Chrono d'un test : préparation puis temps tenu, avec les signaux du lecteur (3-2-1, début, fin).
 * `stop()` pendant la préparation annule ; pendant la tenue, il fige le résultat (`done`).
 * Le compte s'arrête quand l'écran qui l'a lancé se démonte.
 */
export function useChrono(signals: Signals, now: () => number = Date.now) {
  const view = ref<ChronoAt | { phase: "done"; seconds: number } | null>(null);
  let timer: ReturnType<typeof setInterval> | null = null;
  let startedAt = 0;

  function clear(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }

  function update(): void {
    const at = chronoAt({ startedAt, now: now() });
    const was = view.value;
    if (at.phase === "run" && was?.phase === "prep") signals.start();
    if (at.phase === "prep" && at.remaining <= 3) {
      if (was?.phase !== "prep" || was.remaining !== at.remaining) signals.tick();
    }
    view.value = at;
  }

  function start(): void {
    clear();
    startedAt = now();
    view.value = chronoAt({ startedAt, now: startedAt });
    timer = setInterval(update, 250);
  }

  function stop(): void {
    if (timer === null) return;
    clear();
    // L'heure d'arrêt, pas celle du dernier battement.
    const at = chronoAt({ startedAt, now: now() });
    if (at.phase === "prep") {
      view.value = null;
      return;
    }
    view.value = { phase: "done", seconds: at.elapsed };
    signals.signal();
  }

  if (getCurrentScope()) onScopeDispose(clear);

  return { view, start, stop };
}
