<script setup lang="ts">
import { computed, ref, toRaw, watch } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ownedFor, seanceMissing } from "../../../domain/materiel";
import { estimateMinutes } from "../../../domain/minutes";
import { copySeance, emptyPhases, type Modele } from "../../../domain/modeles";
import { slugify } from "../../../domain/studio-edit";
import { useDesk } from "../desk";
import { seanceImages } from "../nav";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";

/** « Partir de quoi ? » : un modèle, une copie ou une séance vide. Rien d'écrit avant Enregistrer. */
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const router = useRouter();

type Choice = { kind: "modele"; slug: string } | { kind: "copy" } | { kind: "empty" };
const choice = ref<Choice>({ kind: "empty" });
const source = ref("");
const name = ref("");
/** Nom tapé à la main : un autre choix ne l'écrase plus. */
const named = ref(false);

const state = computed(() => (store.state ? toRaw(store.state) : null));
const seances = computed(() =>
  [...(state.value?.studio.seances ?? [])].sort((a, b) => a.title.localeCompare(b.title, "fr")),
);
const usable = (m: Modele): boolean => {
  const st = state.value!;
  const steps = m.seance.phases.flatMap((p) => p.steps);
  if (steps.some((s) => s.slug && !st.studio.exercises.some((e) => e.slug === s.slug)))
    return false;
  const owned = st.materiel.value;
  if (!owned) return true;
  return seanceMissing(m.seance, st.studio, ownedFor(owned, "")).length === 0;
};
const modeles = computed(() =>
  (state.value?.modeles.items ?? []).filter(usable).map((m) => ({
    slug: m.slug,
    title: m.seance.title,
    minutes: estimateMinutes(m.seance),
    images: seanceImages(m.seance.phases, state.value!.studio),
  })),
);

function suggested(): string {
  const c = choice.value;
  if (c.kind === "modele") return modeles.value.find((m) => m.slug === c.slug)?.title ?? "";
  if (c.kind === "copy") {
    const s = seances.value.find((x) => x.slug === source.value);
    return s ? `${s.title} (copie)` : "";
  }
  return "Nouvelle séance";
}
function pick(c: Choice): void {
  choice.value = c;
  if (!named.value) name.value = suggested();
}
watch(
  () => desk.creating,
  (c) => {
    if (!c) return;
    named.value = false;
    source.value = c.from ?? desk.slug ?? seances.value[0]?.slug ?? "";
    const first = modeles.value[0];
    pick(
      c.from ? { kind: "copy" } : first ? { kind: "modele", slug: first.slug } : { kind: "empty" },
    );
  },
  { immediate: true },
);

const ready = computed(
  () => slugify(name.value) !== "" && (choice.value.kind !== "copy" || source.value !== ""),
);

function freeSlug(base: string): string {
  const taken = new Set([
    ...seances.value.map((s) => s.slug),
    ...Object.keys(drafts.entries),
    ...(state.value?.invalid ?? []).map((n) => n.path.split("/").at(-1)!.replace(/\.md$/, "")),
  ]);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}

function create(): void {
  const st = state.value;
  if (!st || !ready.value) return;
  const title = name.value.trim();
  const slug = freeSlug(slugify(title));
  const c = choice.value;
  if (c.kind === "empty") drafts.create(slug, { title, phases: emptyPhases() });
  else if (c.kind === "modele") {
    const m = st.modeles.items.find((x) => x.slug === c.slug)!;
    drafts.create(slug, copySeance(m.seance, title), m.body);
  } else {
    // La copie part de ce qui est à l'écran, brouillon compris.
    const draft = drafts.open(source.value)?.draft;
    if (!draft) return;
    const { body, ...seance } = draft.form;
    drafts.create(slug, copySeance(seance, title), body, draft.dehors);
  }
  desk.creating = null;
  void router.push({ name: "studio-seance", params: { slug } });
}
const tile =
  "hover-tint flex min-w-0 flex-col gap-2 rounded-2xl border border-border p-3 text-left aria-checked:border-accent aria-checked:bg-surface-2";
</script>

<template>
  <Dialog :open="desk.creating !== null" @update:open="(o) => !o && (desk.creating = null)">
    <DialogContent
      class="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-3xl"
      data-testid="new-dialog"
    >
      <div>
        <DialogTitle>Partir de quoi ?</DialogTitle>
        <DialogDescription class="sr-only">
          Un modèle, la copie d'une séance ou une séance vide
        </DialogDescription>
      </div>
      <div
        role="radiogroup"
        aria-label="Point de départ"
        class="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5 overflow-y-auto p-1"
      >
        <button
          v-for="m in modeles"
          :key="m.slug"
          type="button"
          role="radio"
          :aria-checked="choice.kind === 'modele' && choice.slug === m.slug"
          :class="tile"
          :data-modele="m.slug"
          @click="pick({ kind: 'modele', slug: m.slug })"
        >
          <span
            class="grid h-24 grid-cols-3 gap-0.5 rounded-xl bg-plate-paper p-1"
            aria-hidden="true"
          >
            <img
              v-for="src in m.images"
              :key="src"
              :src="src"
              alt=""
              class="h-full min-h-0 w-full object-contain"
            />
          </span>
          <span class="font-semibold">{{ m.title }}</span>
          <span class="text-sm text-muted-foreground">{{ m.minutes }} min</span>
        </button>
        <button
          v-if="seances.length > 0"
          type="button"
          role="radio"
          :aria-checked="choice.kind === 'copy'"
          :class="tile"
          data-testid="new-copy"
          @click="pick({ kind: 'copy' })"
        >
          <span class="font-semibold">Copier une séance</span>
          <span class="text-sm text-muted-foreground">Une des tiennes, à changer ensuite</span>
        </button>
        <button
          type="button"
          role="radio"
          :aria-checked="choice.kind === 'empty'"
          :class="tile"
          data-testid="new-empty"
          @click="pick({ kind: 'empty' })"
        >
          <span class="font-semibold">Séance vide</span>
          <span class="text-sm text-muted-foreground">Échauffement, Corps, Retour au calme</span>
        </button>
      </div>
      <form class="flex flex-wrap items-end gap-3" @submit.prevent="create">
        <label
          v-if="choice.kind === 'copy'"
          class="flex min-w-48 flex-1 flex-col gap-1 text-sm text-muted-foreground"
        >
          Séance à copier
          <select
            v-model="source"
            class="h-11 rounded-xl border border-border-strong bg-background px-3 text-base text-foreground"
            data-testid="new-source"
            @change="pick({ kind: 'copy' })"
          >
            <option v-for="s in seances" :key="s.slug" :value="s.slug">{{ s.title }}</option>
          </select>
        </label>
        <label class="flex min-w-48 flex-1 flex-col gap-1 text-sm text-muted-foreground">
          Nom
          <input
            v-model="name"
            class="h-11 rounded-xl border border-border-strong bg-background px-3 text-base text-foreground"
            data-testid="new-name"
            @input="named = true"
          />
        </label>
        <Button type="submit" size="xl" :disabled="!ready" data-testid="new-create">Créer</Button>
      </form>
    </DialogContent>
  </Dialog>
</template>
