import { onMounted, ref, shallowRef } from "vue";
import type { JournalEntry } from "../../domain/journal";
import { getJournal } from "./api";

/** Journal lu sur l'ordinateur ; `entries` nul tant qu'il n'est pas lu. */
export function useJournal() {
  const entries = shallowRef<JournalEntry[] | null>(null);
  const error = ref<string | null>(null);
  async function read(): Promise<void> {
    const res = await getJournal();
    error.value = res.ok ? null : res.error;
    if (res.ok) entries.value = res.data.entries;
  }
  onMounted(read);
  return { entries, error, read };
}
