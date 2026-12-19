<script setup lang="ts">
import { Check, ChevronRight, Pause, Play } from "@lucide/vue";
import PrevButton from "@/components/PrevButton.vue";
import { Button } from "@/components/ui/button";

/**
 * « Préc. » · rond · « Suiv. » du panneau sombre ; `icon` absent : une case ronde à cocher, une série
 * se compte en la touchant (`checked` : cochée, le temps de le voir). `text` : ce que fait le rond, pour les lecteurs d'écran ; vide, sa place reste.
 */
defineProps<{
  text: string;
  icon?: "play" | "pause" | undefined;
  checked?: boolean;
  first: boolean;
  skipLabel?: string | undefined;
}>();
defineEmits<{ previous: []; primary: []; skip: [] }>();
</script>

<template>
  <div
    class="grid grid-cols-[1fr_auto_1fr] items-center"
    data-stable="actions"
    data-testid="actions"
  >
    <PrevButton
      short
      class="justify-self-start hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
      label="Précédent : revenir à l'exercice d'avant"
      :disabled="first"
      @click="$emit('previous')"
    />
    <Button
      v-if="text"
      size="primary-action"
      class="size-[72px] min-h-0 w-[72px] rounded-full p-0"
      :class="{
        'border-4 border-accent bg-transparent text-accent hover:bg-transparent': !icon && !checked,
      }"
      :data-checked="checked || undefined"
      data-stable="bouton"
      data-testid="primary"
      @click="$emit('primary')"
    >
      <component
        :is="icon === 'pause' ? Pause : icon === 'play' ? Play : Check"
        class="size-8"
        :stroke-width="icon ? undefined : 3"
        aria-hidden="true"
      />
      <span class="sr-only">{{ text }}</span>
    </Button>
    <span v-else class="size-[72px]" aria-hidden="true" />
    <Button
      variant="ghost"
      size="xl"
      class="justify-self-end px-2 text-base hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
      :aria-label="skipLabel ?? 'Suivant : passer cet exercice'"
      data-testid="action-skip"
      @click="$emit('skip')"
    >
      Suiv.<ChevronRight class="size-5" aria-hidden="true" />
    </Button>
  </div>
</template>
