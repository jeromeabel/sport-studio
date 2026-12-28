import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { PARCOURS_SLUG, ParcoursList } from "../../domain/parcours";
import { saveNote } from "./api";
import { stepBack, stepForward, type Timeline } from "./history";
import { useStudioStore } from "./store";

const PATH = `data/parcours/${PARCOURS_SLUG}.md`;
const WAIT = 600;
export type ParcoursStatus = "saved" | "saving" | "error" | "conflict";

/** Les parcours de footing : chaque modification s'écrit seule, et se défait. */
export function useParcours() {
  const store = useStudioStore();
  const line = shallowRef<Timeline<ParcoursList>>({
    draft: { parcours: [] },
    past: [],
    future: [],
  });
  const status = ref<ParcoursStatus>("saved");
  const error = ref<string | null>(null);
  let base: string | null = null;
  let dirty = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | null = null;

  /** La note ne se lit pas : rien ne s'écrit par-dessus. */
  const invalid = computed(() => store.state?.invalid.find((n) => n.path === PATH));

  function read(): void {
    clearTimeout(timer);
    dirty = false;
    base = store.version(PATH);
    line.value = {
      draft: JSON.parse(JSON.stringify(store.state?.studio.parcours ?? { parcours: [] })),
      past: [],
      future: [],
    };
    status.value = "saved";
    error.value = null;
  }
  // Changée ailleurs : relue, sauf si une modification attend (l'écriture dira le conflit).
  watch(
    () => [!!store.state, store.version(PATH)] as const,
    ([ready, version], old) => {
      if (ready && !dirty && !running && (!old?.[0] || version !== base)) read();
    },
    { immediate: true },
  );

  async function write(): Promise<void> {
    clearTimeout(timer);
    if (running) await running;
    if (!dirty) return;
    dirty = false;
    status.value = "saving";
    running = (async () => {
      const res = await saveNote({
        kind: "parcours",
        slug: PARCOURS_SLUG,
        base,
        data: line.value.draft,
      });
      if (res.ok) {
        base = res.data.versions[PATH] ?? null;
        store.apply(res.data);
        if (!dirty) status.value = "saved";
        error.value = null;
      } else {
        dirty = true;
        status.value = res.status === 409 ? "conflict" : "error";
        error.value = res.error;
      }
    })();
    await running;
    running = null;
  }
  function changed(): void {
    dirty = true;
    if (status.value === "conflict") return;
    status.value = "saving";
    clearTimeout(timer);
    timer = setTimeout(() => void write(), WAIT);
  }

  function edit(change: (list: ParcoursList) => void): void {
    const { draft, past } = line.value;
    const next = JSON.parse(JSON.stringify(draft)) as ParcoursList;
    change(next);
    if (JSON.stringify(next) === JSON.stringify(draft)) return;
    line.value = { draft: next, past: [...past, { draft }].slice(-200), future: [] };
    changed();
  }
  function step(move: typeof stepBack | typeof stepForward): void {
    const next = move(line.value);
    if (!next) return;
    line.value = next;
    changed();
  }
  onBeforeUnmount(() => {
    if (dirty && status.value !== "conflict") void write();
  });

  return {
    list: computed(() => line.value.draft),
    canUndo: computed(() => line.value.past.length > 0),
    canRedo: computed(() => line.value.future.length > 0),
    undo: () => step(stepBack),
    redo: () => step(stepForward),
    edit,
    retry: write,
    reload: async () => {
      await store.load();
      read();
    },
    status,
    error,
    invalid,
  };
}
