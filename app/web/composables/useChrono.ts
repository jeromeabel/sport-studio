import { getCurrentScope, onScopeDispose, ref } from "vue";
import { chronoAt } from "../../domain/chrono";

type Signals = { tick: () => void; start: () => void; signal: () => void };

/**
 * Chrono d'un test : préparation puis tenu, avec les signaux du lecteur (3-2-1, début, fin).
 * S'arrête seul à la fin, sur `stop()` ou quand l'écran qui l'a lancé se démonte.
 */
export function useChrono(signals: Signals, now: () => number = Date.now) {
  const view = ref<{ phase: "prep" | "hold"; remaining: number; hold: number } | null>(null);
  let timer: ReturnType<typeof setInterval> | null = null;

  function stop(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
    view.value = null;
  }

  function start(hold: number): void {
    stop();
    const startedAt = now();
    const update = () => {
      const at = chronoAt({ startedAt, hold, now: now() });
      const was = view.value;
      if (!at) {
        stop();
        signals.signal();
        return;
      }
      if (was?.phase === "prep" && at.phase === "hold") signals.start();
      else if (at.remaining <= 3 && at.remaining !== was?.remaining) signals.tick();
      view.value = { ...at, hold };
    };
    view.value = {
      phase: "prep",
      remaining: chronoAt({ startedAt, hold, now: startedAt })!.remaining,
      hold,
    };
    timer = setInterval(update, 250);
  }

  if (getCurrentScope()) onScopeDispose(stop);

  return { view, start, stop };
}
