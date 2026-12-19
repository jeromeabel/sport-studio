import { useStorage } from "@vueuse/core";

/** Dernier envoi du journal (export ou synchronisation) : ISO, ou date seule avant le lot 20. */
export const useLastExport = () => useStorage<string | null>("lastExportAt", null);
