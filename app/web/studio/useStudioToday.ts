import { useIntervalFn, useNow } from "@vueuse/core";
import { computed, type ComputedRef } from "vue";
import { studioClock } from "./programme";

/** Date du jour `AAAA-MM-JJ`, relue chaque minute : elle suit minuit sans recharger. */
export function useStudioToday(): Readonly<ComputedRef<string>> {
  const now = useNow({ scheduler: (cb) => useIntervalFn(cb, 60_000) });
  // `now` donne la dépendance réactive ; la date vient de l'horloge du studio.
  return computed(() => (now.value, studioClock.today()));
}
