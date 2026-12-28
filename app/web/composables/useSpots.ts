import { computed } from "vue";
import {
  endroitEntry,
  type PhoneSpot,
  phoneSpots,
  type SpotSaid,
} from "../../domain/endroit-notes";
import type { EndroitEntry } from "../../domain/journal";
import { useAppStore } from "../stores/app";

export type NoteSaved = { note: string; spots?: { endroit: PhoneSpot; said: SpotSaid }[] };

/** Endroits du corps à noter un jour donné, et leurs entrées de journal. */
export function useSpots(date: () => string) {
  const store = useAppStore();
  const spots = computed(() => phoneSpots(store.bundle?.endroits ?? [], store.journal, date()));
  const spotEntries = (
    said: readonly { endroit: PhoneSpot; said: SpotSaid }[] = [],
  ): EndroitEntry[] => {
    const now = new Date().toISOString();
    return said.map((s) => endroitEntry({ date: date(), ...s, now }));
  };
  return { spots, spotEntries };
}
