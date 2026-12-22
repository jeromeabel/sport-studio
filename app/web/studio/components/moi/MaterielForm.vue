<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { MATERIEL_PATH, type Item } from "../../../../domain/materiel";
import { ITEMS, useMoi } from "../../moi";
import { useStudioStore } from "../../store";
import MoiHead from "./MoiHead.vue";
import Unreadable from "./Unreadable.vue";

const moi = useMoi();
const store = useStudioStore();
const note = computed(() => moi.materielNote);
const PLACES = [
  { key: "interieur", label: "Chez moi" },
  { key: "exterieur", label: "Dehors" },
] as const;
const dehors = computed(() =>
  (note.value?.data?.dehors ?? []).map((slug) => ({
    slug,
    title: store.state?.studio.seances.find((s) => s.slug === slug)?.title ?? slug,
  })),
);
function toggle(place: "interieur" | "exterieur", item: Item): void {
  const d = moi.materiel;
  if (!d) return;
  d[place] = d[place].includes(item) ? d[place].filter((i) => i !== item) : [...d[place], item];
}
</script>

<template>
  <div class="flex h-full flex-col">
    <MoiHead
      name="materiel"
      summary="Ce que tu as sous la main, pour ne montrer que des exercices faisables."
      :saves="!note?.error"
      @save="moi.save('materiel', 'Matériel enregistré.')"
    />
    <Unreadable v-if="note?.error" :path="MATERIEL_PATH" />
    <div
      v-else-if="moi.materiel && note"
      class="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-24"
      data-testid="materiel-form"
    >
      <p v-if="!note.present" class="mb-4 max-w-[65ch]">
        Rien n'est encore décrit : tous les exercices sont montrés. Le premier enregistrement active
        le filtre.
      </p>
      <table class="w-full max-w-xl">
        <thead>
          <tr class="text-sm text-muted-foreground">
            <th class="text-left font-normal">Objet</th>
            <th v-for="p in PLACES" :key="p.key" class="w-24 font-normal">{{ p.label }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="i in ITEMS" :key="i.id" class="border-b border-border">
            <th scope="row" class="text-left font-semibold">{{ i.label }}</th>
            <td v-for="p in PLACES" :key="p.key">
              <label class="hover-tint grid h-11 cursor-pointer place-items-center rounded-lg">
                <input
                  type="checkbox"
                  class="size-5 accent-primary"
                  :checked="moi.materiel[p.key].includes(i.id)"
                  :aria-label="`${i.label}, ${p.label.toLowerCase()}`"
                  :data-item="`${p.key}:${i.id}`"
                  @change="toggle(p.key, i.id)"
                />
              </label>
            </td>
          </tr>
        </tbody>
      </table>
      <h2 class="mt-8 font-semibold">Séances qui se font dehors</h2>
      <p v-if="dehors.length === 0" class="mt-1 text-muted-foreground">
        Aucune. Ça se coche dans les réglages d'une séance.
      </p>
      <ul v-else class="mt-1">
        <li v-for="s in dehors" :key="s.slug">
          <RouterLink
            :to="{ name: 'studio-seance', params: { slug: s.slug } }"
            class="inline-flex min-h-9 items-center underline underline-offset-4"
            >{{ s.title }}</RouterLink
          >
        </li>
      </ul>
      <label class="mt-8 block max-w-[75ch]">
        <span class="font-semibold">Autres objets et remarques</span>
        <span class="block text-sm text-muted-foreground"
          >Pour toi et le coach : ce qui est écrit ici n'entre pas dans le filtre.</span
        >
        <textarea
          v-model="moi.materiel.body"
          rows="8"
          class="mt-2 w-full rounded-xl border border-border-strong bg-background p-3"
          data-testid="body"
        />
      </label>
    </div>
  </div>
</template>
