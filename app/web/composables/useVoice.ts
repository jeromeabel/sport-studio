import { computed, getCurrentScope, onScopeDispose, ref, shallowRef } from "vue";
import { useStorage } from "@vueuse/core";
import { pickFrenchVoice } from "../../domain/voice";

/** Réglage « Voix » : coupé par défaut. */
export const useVoicePref = () => useStorage("voix", false);

/** Au-delà, l'appareil n'a pas de voix à proposer (certains ne préviennent jamais). */
const SEARCH_MS = 2000;

const synth = (): SpeechSynthesis | undefined =>
  typeof window !== "undefined" &&
  "speechSynthesis" in window &&
  "SpeechSynthesisUtterance" in window
    ? window.speechSynthesis
    : undefined;

/**
 * Voix du lecteur : la synthèse de l'appareil, avec une voix qu'il déclare locale. À côté des
 * bips, jamais à leur place ; tout refus est avalé, le minuteur n'attend jamais la voix.
 */
export function useVoice() {
  const enabled = useVoicePref();
  const voice = shallowRef<SpeechSynthesisVoice | null>(null);
  /** La liste des voix arrive souvent après coup (`voiceschanged`). */
  const searching = ref(synth() !== undefined);
  const status = computed<"searching" | "ready" | "absent">(() =>
    voice.value ? "ready" : searching.value ? "searching" : "absent",
  );
  /** L'essai n'a pas abouti. */
  const failed = ref(false);
  /** Phrase demandée avant l'arrivée des voix. */
  let waiting: string | null = null;
  /** Gardée ici : sans référence, Chrome peut l'oublier en cours de phrase. */
  let current: SpeechSynthesisUtterance | null = null;

  function look(): void {
    try {
      const voices = synth()?.getVoices() ?? [];
      voice.value = pickFrenchVoice(voices);
      if (voices.length > 0) searching.value = false;
    } catch {
      voice.value = null;
      searching.value = false;
    }
    const text = waiting;
    if (text !== null && voice.value) speak(text);
  }

  function hush(): void {
    waiting = null;
    current = null;
    try {
      synth()?.cancel();
    } catch {
      // Rien à faire taire.
    }
  }

  function speak(text: string): void {
    hush();
    const s = synth();
    if (!s || !text) return;
    if (!voice.value) {
      waiting = text;
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice.value;
      u.lang = voice.value.lang.replace("_", "-");
      u.onerror = (e) => {
        // Coupée par la phrase suivante ou par la pause : ce n'est pas un échec.
        if (current === u && e.error !== "canceled" && e.error !== "interrupted")
          failed.value = true;
      };
      current = u;
      s.speak(u);
    } catch {
      failed.value = true;
    }
  }

  const s = synth();
  look();
  s?.addEventListener?.("voiceschanged", look);
  const timer = setTimeout(() => (searching.value = false), SEARCH_MS);
  if (getCurrentScope()) {
    onScopeDispose(() => {
      clearTimeout(timer);
      s?.removeEventListener?.("voiceschanged", look);
      hush();
    });
  }

  return {
    enabled,
    status,
    failed,
    hush,
    /** Pendant la séance : une annonce remplace celle en cours ; rien si le réglage est coupé. */
    say: (text: string) => {
      if (enabled.value) speak(text);
    },
    /** Réglages : entendre la voix, réglage coupé ou non. */
    preview: () => {
      failed.value = false;
      speak("Squat. 3 séries de 10 répétitions. Repos, 1 minute.");
    },
  };
}
