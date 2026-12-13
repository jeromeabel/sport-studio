import { getCurrentScope, onScopeDispose } from "vue";
import { useStorage } from "@vueuse/core";
import { playSound, soundLength, type SoundFamily, type SoundName } from "@/lib/sounds";

type Ctx = AudioContext;
const AudioCtor = (): (new () => Ctx) | undefined =>
  typeof window === "undefined"
    ? undefined
    : (window.AudioContext ??
      (window as unknown as { webkitAudioContext?: new () => Ctx }).webkitAudioContext);

/** Préférences son, sonorité et vibration, partagées par le lecteur et les réglages. */
export function useSignalPrefs() {
  return {
    sound: useStorage("sound", true),
    family: useStorage<SoundFamily>("sonorite", "bois"),
    vibration: useStorage("vibration", true),
  };
}

/**
 * Signaux de l'appli, distincts à l'oreille (`lib/sounds.ts`) : `start` = la tenue commence,
 * `signal` = un segment finit (double vibration), `tick` = décompte 3-2-1 (vibration brève),
 * `touch` = une case cochée, `finale` = séance finie. Son et vibration désactivables séparément ;
 * l'`AudioContext` naît au premier geste (`unlock`).
 */
export function useSignals() {
  const { sound, family, vibration } = useSignalPrefs();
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

  function play(name: SoundName): void {
    if (sound.value && ctx) playSound(ctx, name, family.value);
  }

  function vibrate(pattern: number | number[]): void {
    if (vibration.value && typeof navigator !== "undefined") navigator.vibrate?.(pattern);
  }

  // Un contexte par écran : fermé quand l'écran se démonte.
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
    /** Réglages : faire entendre la sonorité choisie, sans vibrer. */
    preview: () => {
      unlock();
      play("signal");
    },
    start: () => {
      play("start");
      vibrate(120);
    },
    signal: () => {
      play("signal");
      vibrate([200, 100, 200]);
    },
    tick: () => {
      play("tick");
      vibrate(40);
    },
    touch: () => {
      play("touch");
      vibrate(20);
    },
    /** L'écran se ferme pendant l'accord : le contexte est détaché, fermé quand le son s'éteint. */
    finale: () => {
      play("finale");
      vibrate([60, 60, 60, 60, 240]);
      const own = ctx;
      ctx = null;
      if (own) {
        setTimeout(
          () => void own.close().catch(() => undefined),
          soundLength("finale", family.value) * 1000 + 200,
        );
      }
    },
  };
}
