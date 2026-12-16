<script setup lang="ts">
import { computed, ref } from "vue";
import { ArrowDown, ArrowUp, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { Exercise } from "../../../domain/schema";
import { studioImageUrl } from "../store";

/**
 * Paliers d'un test : un texte (ou un nombre) et une image du catalogue par palier.
 * Repère existant (`locked` = nombre de paliers déjà là) : les relevés notés sont des rangs, donc
 * seuls « Ajouter » et la retouche du texte ou de l'image sont libres ; retirer et déplacer
 * restent désactivés pour les paliers d'origine.
 */
const props = defineProps<{
  exercises: Exercise[];
  numeric: boolean;
  unit?: string;
  locked: number;
  lockedHint?: string;
}>();
const paliers = defineModel<string[]>("paliers", { required: true });
const images = defineModel<(string | null)[]>("images", { required: true });

const picking = ref<number | null>(null);
const options = computed(() =>
  props.exercises
    .flatMap((e) => e.postures.map((p) => ({ image: p.image, name: e.name, exercise: e })))
    .sort((a, b) => a.name.localeCompare(b.name, "fr") || a.image.localeCompare(b.image)),
);
const urlOf = (image: string): string | undefined => {
  const o = options.value.find((x) => x.image === image);
  return o ? studioImageUrl(o.exercise, image) : undefined;
};

const frozen = (i: number) => i < props.locked;
const setText = (i: number, v: string) => {
  paliers.value = paliers.value.map((p, j) => (j === i ? v : p));
};
const setImage = (i: number, v: string | null) => {
  images.value = images.value.map((p, j) => (j === i ? v : p));
  picking.value = null;
};
const add = () => {
  paliers.value = [...paliers.value, ""];
  images.value = [...images.value, null];
};
const remove = (i: number) => {
  paliers.value = paliers.value.filter((_, j) => j !== i);
  images.value = images.value.filter((_, j) => j !== i);
  picking.value = null;
};
function move(i: number, by: -1 | 1): void {
  const p = [...paliers.value];
  const im = [...images.value];
  [p[i], p[i + by]] = [p[i + by]!, p[i]!];
  [im[i], im[i + by]] = [im[i + by]!, im[i]!];
  paliers.value = p;
  images.value = im;
}
</script>

<template>
  <fieldset class="flex flex-col gap-2" data-testid="paliers">
    <legend class="mb-1 text-sm text-muted-foreground">Paliers</legend>
    <p
      v-if="locked > 0"
      id="paliers-locked"
      class="text-sm text-muted-foreground"
      data-testid="paliers-locked"
    >
      {{
        lockedHint ??
        "Des relevés existent : on ajoute des paliers à la fin, on retouche les textes, on ne retire ni ne déplace."
      }}
    </p>
    <div
      v-for="(p, i) in paliers"
      :key="i"
      class="flex flex-col gap-1 border border-border p-2"
      data-testid="palier"
    >
      <div class="flex items-center gap-1">
        <span class="w-6 text-sm text-muted-foreground">{{ i + 1 }}</span>
        <input
          :value="p"
          :aria-label="`Palier ${i + 1}`"
          :inputmode="numeric ? 'decimal' : undefined"
          class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1"
          @input="setText(i, ($event.target as HTMLInputElement).value)"
        />
        <span v-if="numeric && unit" class="text-sm text-muted-foreground">{{ unit }}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          :disabled="frozen(i) || frozen(i - 1) || i === 0"
          :aria-describedby="frozen(i) ? 'paliers-locked' : undefined"
          :aria-label="`Monter ${i + 1}`"
          @click="move(i, -1)"
        >
          <ArrowUp />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          :disabled="frozen(i) || frozen(i + 1) || i === paliers.length - 1"
          :aria-describedby="frozen(i) ? 'paliers-locked' : undefined"
          :aria-label="`Descendre ${i + 1}`"
          @click="move(i, 1)"
        >
          <ArrowDown />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          :disabled="frozen(i) || paliers.length === 1"
          :aria-describedby="frozen(i) ? 'paliers-locked' : undefined"
          :aria-label="`Retirer ${i + 1}`"
          @click="remove(i)"
        >
          <X />
        </Button>
      </div>
      <div class="flex items-center gap-2 pl-6">
        <img
          v-if="images[i] && urlOf(images[i]!)"
          :src="urlOf(images[i]!)"
          :alt="`Image du palier ${i + 1}`"
          class="size-12 object-contain"
        />
        <span v-else-if="images[i]" class="text-sm text-destructive">
          Image introuvable : {{ images[i] }}
        </span>
        <span v-else class="text-sm text-muted-foreground">Texte seul</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          :data-image-pick="i"
          @click="picking = picking === i ? null : i"
        >
          Image
        </Button>
        <Button
          v-if="images[i]"
          type="button"
          variant="ghost"
          size="sm"
          :data-image-clear="i"
          @click="setImage(i, null)"
        >
          Texte seul
        </Button>
      </div>
      <ul
        v-if="picking === i"
        class="flex max-h-56 flex-wrap gap-2 overflow-y-auto pl-6"
        data-testid="image-grid"
      >
        <li v-for="o in options" :key="o.image">
          <button
            type="button"
            class="flex w-20 flex-col items-center gap-1 rounded-md border border-border p-1 text-xs hover:bg-surface"
            :data-image="o.image"
            :title="o.name"
            @click="setImage(i, o.image)"
          >
            <img :src="studioImageUrl(o.exercise, o.image)" alt="" class="size-14 object-contain" />
            <span class="line-clamp-2">{{ o.name }}</span>
          </button>
        </li>
        <li v-if="options.length === 0" class="text-sm text-muted-foreground">
          Aucune image au catalogue.
        </li>
      </ul>
    </div>
    <Button
      type="button"
      variant="outline"
      class="self-start"
      data-action="palier-add"
      @click="add"
    >
      Ajouter un palier
    </Button>
  </fieldset>
</template>
