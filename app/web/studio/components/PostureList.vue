<script setup lang="ts">
import { Button } from "@/components/ui/button";

export type PostureRow = { image: string; label: string; url: string; file?: File };

/**
 * Postures d'un exercice : libellé, ordre, retrait (liste modifiée en place) ; les PNG déposés ou
 * choisis remontent par `files`, le parent les envoie (ou les garde jusqu'à la création).
 */
const postures = defineModel<PostureRow[]>({ required: true });
defineProps<{ creating: boolean; error?: string }>();
const emit = defineEmits<{ files: [FileList | File[] | null | undefined] }>();

function move(i: number, by: -1 | 1): void {
  const p = postures.value;
  [p[i], p[i + by]] = [p[i + by]!, p[i]!];
}
const onDrop = (e: DragEvent) => emit("files", e.dataTransfer?.files);
function onPick(e: Event): void {
  const input = e.target as HTMLInputElement;
  emit("files", input.files ? [...input.files] : null);
  input.value = "";
}
</script>

<template>
  <fieldset class="flex flex-col gap-2">
    <legend class="mb-1 text-sm text-muted-foreground">Postures</legend>
    <div
      v-for="(p, i) in postures"
      :key="`${i}-${p.url}`"
      class="flex items-center gap-3"
      data-testid="posture"
    >
      <img :src="p.url" :alt="p.label" class="size-16 rounded-md bg-surface object-contain" />
      <span class="w-40 truncate text-sm text-muted-foreground">
        {{ p.file ? "nommé à l'enregistrement" : p.image }}
      </span>
      <input
        v-model="p.label"
        :aria-label="`Libellé de la posture ${i + 1}`"
        placeholder="Libellé"
        class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1"
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        :disabled="i === 0"
        data-action="posture-up"
        @click="move(i, -1)"
      >
        Monter
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        :disabled="i === postures.length - 1"
        data-action="posture-down"
        @click="move(i, 1)"
      >
        Descendre
      </Button>
      <Button type="button" variant="ghost" size="sm" @click="postures.splice(i, 1)">
        Retirer
      </Button>
    </div>
    <div
      class="flex flex-col items-start gap-2 border border-dashed border-border p-4"
      data-testid="dropzone"
      @dragover.prevent
      @drop.prevent="onDrop"
    >
      <p class="text-sm text-muted-foreground">
        Déposer un PNG ici{{ creating ? "" : " (envoyé tout de suite, à enregistrer ensuite)" }}
      </p>
      <label class="cursor-pointer text-sm underline underline-offset-4">
        ou choisir un fichier
        <input type="file" accept="image/png" multiple class="sr-only" @change="onPick" />
      </label>
    </div>
    <p v-if="error" class="text-sm text-destructive">{{ error }}</p>
  </fieldset>
</template>
