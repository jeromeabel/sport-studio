import { getCurrentScope, onScopeDispose } from "vue";
import { useStorage } from "@vueuse/core";

type Ctx = AudioContext;
const AudioCtor = (): (new () => Ctx) | undefined =>
  typeof window === "undefined"
    ? undefined
    : (window.AudioContext ??
      (window as unknown as { webkitAudioContext?: new () => Ctx }).webkitAudioContext);

/** Préférences son / vibration, partagées par le lecteur et les réglages. */
export function useSignalPrefs() {
  return { sound: useStorage("sound", true), vibration: useStorage("vibration", true) };
}

/**
 * Signaux du lecteur, distincts à l'oreille : `signal` = fin de segment (880 Hz, 400 ms, double
 * vibration) ; `tick` = décompte 3-2-1 (660 Hz, 80 ms, vibration brève). Son et vibration
 * désactivables séparément ; l'`AudioContext` naît au premier geste (`unlock`).
 */
export function useSignals() {
  const { sound, vibration } = useSignalPrefs();
  let ctx: Ctx | null = null;

  function unlock(): void {
    const Ctor = AudioCtor();
    if (!Ctor) return;
    try {
      ctx ??= new Ctor();
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    } catch {
      ctx = null;
    }
  }

  function beep(hz: number, ms: number): void {
    if (!sound.value || !ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = hz;
    // Attaque et relâche de 10 ms : pas de clic.
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.4, t + 0.01);
    gain.gain.setValueAtTime(0.4, t + ms / 1000 - 0.01);
    gain.gain.linearRampToValueAtTime(0, t + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + ms / 1000);
  }

  function vibrate(pattern: number | number[]): void {
    if (vibration.value && typeof navigator !== "undefined") navigator.vibrate?.(pattern);
  }

  // Un contexte par écran de lecteur : fermé quand l'écran se démonte.
  if (getCurrentScope()) {
    onScopeDispose(() => {
      void ctx?.close().catch(() => undefined);
      ctx = null;
    });
  }

  return {
    sound,
    vibration,
    unlock,
    signal: () => {
      beep(880, 400);
      vibrate([200, 100, 200]);
    },
    tick: () => {
      beep(660, 80);
      vibrate(40);
    },
  };
}
