import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useEventListener } from "@vueuse/core";
import { cleanFiche, Fiche } from "../../domain/fiche";
import { getFiche, saveFiche } from "./api";
import { LIVE_SAVE_MS } from "./seance-drafts";

/** `todo` : il manque une information, rien n'est écrit tant qu'elle n'y est pas. */
export type FicheStatus = "idle" | "todo" | "saving" | "saved" | "error" | "conflict";
const PAST_MAX = 200;

const MISSING: Record<string, string> = {
  titre: "le nom",
  texte: "le texte",
  quand: "la date affichée",
  qui: "de qui il vient",
  date: "la date",
  kg: "le poids",
  valeur: "la première ligne",
  du: "le mois",
  au: "le mois",
  nom: "le nom",
};

/** La fiche du profil, modifiée sur la page et enregistrée seule. Jamais son texte dans un message. */
export function useFiche() {
  const loaded = ref(false);
  const readError = ref<string | null>(null);
  const noteError = ref<string | null>(null);
  const data = ref<Fiche | null>(null);
  const status = ref<FicheStatus>("idle");
  const past = ref<string[]>([]);
  const future = ref<string[]>([]);
  let version: string | null = null;
  let lastValid = "";
  let lastKey: string | null = null;
  let dirty = false;
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const photo = (): string => JSON.stringify(data.value);
  const checked = () => Fiche.safeParse(cleanFiche(data.value));

  async function read(): Promise<void> {
    const res = await getFiche();
    readError.value = res.ok ? null : res.error;
    if (!res.ok) return;
    clearTimeout(timer);
    dirty = false;
    version = res.data.version;
    noteError.value = res.data.error;
    data.value = res.data.data;
    lastValid = photo();
    past.value = [];
    future.value = [];
    lastKey = null;
    status.value = "idle";
    loaded.value = true;
  }
  onMounted(read);

  /** Pas encore de fiche : une vide, écrite au premier champ rempli. */
  function begin(): void {
    data.value = Fiche.parse({});
    lastValid = photo();
  }

  function touched(): void {
    const r = checked();
    if (r.success) lastValid = photo();
    if (status.value === "conflict") return;
    dirty = true;
    status.value = r.success ? "saving" : "todo";
    clearTimeout(timer);
    if (r.success) timer = setTimeout(() => void flush(), LIVE_SAVE_MS);
  }

  async function flush(): Promise<void> {
    clearTimeout(timer);
    while (running) await running;
    if (!dirty || status.value === "conflict") return;
    const r = checked();
    if (!r.success) return;
    dirty = false;
    status.value = "saving";
    running = saveFiche(version, r.data).then((res) => {
      running = null;
      if (res.ok) {
        version = res.data.version;
        if (!dirty) status.value = "saved";
        return;
      }
      dirty = true;
      status.value = res.status === 409 ? "conflict" : "error";
    });
    await running;
  }

  /** Même clé de suite (frappe dans un champ) : un seul pas d'annulation. */
  function edit(key: string | null, change: (f: Fiche) => void): void {
    if (!data.value) return;
    if (key === null || key !== lastKey) past.value = [...past.value, photo()].slice(-PAST_MAX);
    lastKey = key;
    future.value = [];
    change(data.value);
    touched();
  }
  function step(from: typeof past, to: typeof past): void {
    const back = from.value.at(-1);
    if (back === undefined) return;
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, photo()];
    data.value = JSON.parse(back) as Fiche;
    lastKey = null;
    touched();
  }
  /** Revenir à un état gardé, en un seul pas. */
  function restore(state: string): void {
    if (state === photo()) return;
    past.value = [...past.value, photo()].slice(-PAST_MAX);
    future.value = [];
    lastKey = null;
    data.value = JSON.parse(state) as Fiche;
    touched();
  }

  /** En quittant un volet : ce qui ne peut pas s'écrire n'est pas gardé. Dit ce qui manquait. */
  function settle(): string | null {
    lastKey = null;
    if (!data.value) return null;
    const r = checked();
    if (r.success) return null;
    const field = r.error.issues[0]?.path.findLast((p) => typeof p === "string");
    data.value = JSON.parse(lastValid) as Fiche;
    const ok = (s: string) => s !== lastValid && Fiche.safeParse(cleanFiche(JSON.parse(s))).success;
    past.value = past.value.filter(ok);
    future.value = [];
    touched();
    return MISSING[String(field)] ?? "une information";
  }

  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    if (!dirty && !running) return;
    void flush();
    e.preventDefault();
  });
  onBeforeUnmount(() => {
    settle();
    void flush();
  });

  return {
    loaded,
    readError,
    noteError,
    data,
    status,
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
    read,
    begin,
    flush,
    photo,
    edit,
    undo: () => step(past, future),
    redo: () => step(future, past),
    restore,
    settle,
  };
}
export type FicheDesk = ReturnType<typeof useFiche>;
export type EditFiche = FicheDesk["edit"];
