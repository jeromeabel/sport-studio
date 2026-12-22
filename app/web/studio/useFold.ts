import { ref } from "vue";

/** Partie repliable d'un écran, dont l'état ouvert est retenu sur cet ordinateur. */
export function useFold(key: string, start = false) {
  const read = (): boolean => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? start : v === "1";
    } catch {
      return start;
    }
  };
  const open = ref(read());
  function onToggle(e: Event): void {
    open.value = (e.target as HTMLDetailsElement).open;
    try {
      localStorage.setItem(key, open.value ? "1" : "0");
    } catch {
      // Stockage refusé : l'état vaut pour cette fenêtre.
    }
  }
  return { open, onToggle };
}
