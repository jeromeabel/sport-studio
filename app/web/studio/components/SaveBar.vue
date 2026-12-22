<script setup lang="ts">
import { inject } from "vue";
import { Button } from "@/components/ui/button";

/** Barre d'enregistrement : état, liste des changements, annuler ; les boutons viennent du parent. */
withDefaults(
  defineProps<{
    dirty: boolean;
    changes: string[];
    busy?: boolean;
    cleanLabel?: string;
    dirtyLabel?: string;
    cancelLabel?: string;
    /** Phrase sous l'état (ce que fait l'enregistrement). */
    hint?: string;
    /** Barre d'une seule ligne (panneau étroit) : Annuler discret, pas de retour à la ligne. */
    compact?: boolean;
  }>(),
  {
    busy: false,
    cleanLabel: "Aucune modification",
    dirtyLabel: "Modifié",
    cancelLabel: "Annuler les modifications",
    hint: undefined,
    compact: false,
  },
);
defineEmits<{ cancel: [] }>();
const inDesk = inject("studioInDesk", false);
</script>

<template>
  <div
    class="sticky bottom-0 z-10 flex items-center gap-3 border-t border-border bg-background px-4 py-3"
    :class="{ 'flex-wrap': !compact }"
    :aria-busy="busy"
  >
    <div
      class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1"
      :class="{ 'basis-full': inDesk && !compact }"
      role="status"
    >
      <span
        aria-hidden="true"
        class="size-2.5 shrink-0 rounded-full"
        :class="dirty ? 'bg-accent' : 'border-2 border-border-strong'"
      />
      <span class="font-semibold">{{ dirty ? dirtyLabel : cleanLabel }}</span>
      <ul
        v-if="dirty && changes.length"
        class="flex flex-wrap gap-x-3 text-sm text-muted-foreground"
      >
        <li v-for="(c, i) in changes" :key="`${i}-${c}`">{{ c }}</li>
      </ul>
      <p v-if="hint" class="basis-full text-sm text-muted-foreground">{{ hint }}</p>
    </div>
    <div class="ml-auto flex items-center gap-2" :class="{ 'flex-wrap': !compact }">
      <Button
        v-if="dirty"
        type="button"
        :variant="compact ? 'ghost' : 'secondary'"
        :size="compact ? 'lg' : 'xl'"
        @click="$emit('cancel')"
      >
        {{ cancelLabel }}
      </Button>
      <slot name="actions" />
    </div>
  </div>
</template>
