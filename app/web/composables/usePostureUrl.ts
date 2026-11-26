import { onScopeDispose, ref, toValue, watch, type MaybeRefOrGetter } from "vue";
import type { SportDb } from "../db";

/** URL d'objet d'une posture stockée (`db.postures`), révoquée au changement et au démontage. */
export function usePostureUrl(db: SportDb, path: MaybeRefOrGetter<string | undefined>) {
  const url = ref<string | null>(null);
  let current: string | null = null;
  let seq = 0;

  const revoke = () => {
    if (current) URL.revokeObjectURL(current);
    current = null;
    url.value = null;
  };

  watch(
    () => toValue(path),
    async (p) => {
      const mine = ++seq;
      revoke();
      if (!p || typeof URL.createObjectURL !== "function") return;
      const row = await db.postures.get(p).catch(() => undefined);
      if (!row || mine !== seq) return;
      current = URL.createObjectURL(new Blob([row.bytes as BlobPart], { type: row.mime }));
      url.value = current;
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    seq++;
    revoke();
  });
  return url;
}
