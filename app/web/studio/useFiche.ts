import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useEventListener } from "@vueuse/core";
import { cleanFiche, Fiche } from "../../domain/fiche";
import { getFiche, saveFiche } from "./api";

export type FicheStatus = "idle" | "saving" | "saved" | "error" | "conflict";
const PAST_MAX = 200;
/** Pas d'une autre note de la page (matériel) : elle s'écrit elle-même ; faux = rien n'a bougé. */
export type OutsideStep = { back: () => Promise<boolean>; again: () => Promise<boolean> };
type Step = string | OutsideStep;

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
  note: "tes mots, ou un choix",
};
/** Une note d'endroit a des jours, pas des mois. */
const MISSING_NOTE: Record<string, string> = { du: "la date", au: "une fin après le début" };

/** La fiche du profil, modifiée dans un volet, écrite avec « Enregistrer ». Jamais son texte dans un message. */
export function useFiche() {
  const loaded = ref(false);
  const readError = ref<string | null>(null);
  const noteError = ref<string | null>(null);
  const data = ref<Fiche | null>(null);
  const status = ref<FicheStatus>("idle");
  const past = shallowRef<Step[]>([]);
  const future = shallowRef<Step[]>([]);
  /** Un pas d'une autre note est en train de s'écrire. */
  const stepping = ref(false);
  let version: string | null = null;
  /** Volet ouvert : ce qui est gardé si on annule. Rien ne s'écrit avant `keep`. */
  let held: { state: string; past: Step[] } | null = null;
  let dirty = false;
  let running: Promise<void> | null = null;

  const photo = (): string => JSON.stringify(data.value);
  const parse = (f: unknown) => Fiche.safeParse(cleanFiche(f as Fiche | null));

  async function read(): Promise<void> {
    const res = await getFiche();
    readError.value = res.ok ? null : res.error;
    if (!res.ok) return;
    held = null;
    dirty = false;
    version = res.data.version;
    noteError.value = res.data.error;
    data.value = res.data.data;
    past.value = [];
    future.value = [];
    status.value = "idle";
    loaded.value = true;
  }
  onMounted(read);

  /** Pas encore de fiche : une vide, écrite au premier « Enregistrer ». */
  function begin(): void {
    data.value = Fiche.parse({});
  }

  function touched(): void {
    dirty = true;
    void flush();
  }

  async function flush(): Promise<void> {
    while (running) await running;
    if (!dirty || status.value === "conflict") return;
    const r = parse(held ? JSON.parse(held.state) : data.value);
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

  /** Ouvre un brouillon : « Enregistrer » le garde en un seul pas d'annulation. */
  function hold(): void {
    held = { state: photo(), past: past.value };
  }
  const changed = () => held !== null && photo() !== held.state;
  /** Abandonne le brouillon. */
  function drop(): void {
    if (held && changed()) data.value = JSON.parse(held.state) as Fiche | null;
    held = null;
  }
  /** Écrit le brouillon ; sinon dit ce qui manque, et le garde ouvert. */
  function keep(): string | null {
    if (!held) return null;
    const r = parse(data.value);
    if (!r.success) {
      const path = r.error.issues[0]?.path ?? [];
      const field = path.findLast((p) => typeof p === "string");
      if (path.includes("notes") && MISSING_NOTE[String(field)])
        return MISSING_NOTE[String(field)]!;
      return MISSING[String(field)] ?? "une information";
    }
    const moved = changed();
    if (moved) {
      past.value = [...held.past, held.state].slice(-PAST_MAX);
      future.value = [];
    }
    held = null;
    if (moved) touched();
    return null;
  }
  function edit(change: (f: Fiche) => void): void {
    if (held && data.value) change(data.value);
  }
  function record(step: OutsideStep): void {
    past.value = [...past.value, step].slice(-PAST_MAX);
    future.value = [];
  }
  async function step(way: keyof OutsideStep): Promise<void> {
    const [from, to] = way === "back" ? [past, future] : [future, past];
    const back = from.value.at(-1);
    if (back === undefined || held || stepping.value) return;
    if (typeof back !== "string") {
      stepping.value = true;
      const ok = await back[way]().finally(() => (stepping.value = false));
      // La fiche relue entre-temps a pu vider les pas.
      if (!ok || from.value.at(-1) !== back) return;
      from.value = from.value.slice(0, -1);
      to.value = [...to.value, back];
      return;
    }
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, photo()];
    data.value = JSON.parse(back) as Fiche;
    touched();
  }

  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    if (!dirty && !running && !changed()) return;
    void flush();
    e.preventDefault();
  });
  onBeforeUnmount(() => {
    drop();
    void flush();
  });

  return {
    loaded,
    readError,
    noteError,
    data,
    status,
    canUndo: computed(() => past.value.length > 0 && !stepping.value),
    canRedo: computed(() => future.value.length > 0 && !stepping.value),
    read,
    begin,
    flush,
    hold,
    changed,
    drop,
    keep,
    edit,
    record,
    undo: () => step("back"),
    redo: () => step("again"),
  };
}
export type FicheDesk = ReturnType<typeof useFiche>;
export type EditFiche = FicheDesk["edit"];
