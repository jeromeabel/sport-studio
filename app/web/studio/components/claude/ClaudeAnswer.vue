<script setup lang="ts">
import { computed, ref } from "vue";
import { useTimeoutFn } from "@vueuse/core";
import { renderNote } from "../../../../domain/note-parts";
import type { Message } from "../../claude";
import { citedAnswer, plainAnswer } from "../../claude-text";
import { useOpenSeance } from "../../useOpenSeance";
import ExerciseLine from "../ExerciseLine.vue";
import NoteBlocks from "../moi/NoteBlocks.vue";

/** Une réponse : le texte, puis les exercices cités, prêts à ajouter. */
const props = defineProps<{ message: Message; busy: boolean }>();
const { find } = useOpenSeance();
const answer = computed(() => citedAnswer(props.message.text, (s) => find(s) !== null));
const blocks = computed(() => renderNote(answer.value.body));

const copied = ref<"oui" | "non" | null>(null);
const { start } = useTimeoutFn(() => (copied.value = null), 2000, { immediate: false });
async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(plainAnswer(props.message.text));
    copied.value = "oui";
  } catch {
    copied.value = "non";
  }
  start();
}
</script>

<template>
  <div class="flex flex-col gap-2 text-[15px]" data-testid="claude-answer">
    <NoteBlocks v-if="answer.body" :blocks="blocks" />
    <p v-if="busy" class="text-sm text-muted-foreground" data-testid="claude-step">
      {{ message.step ?? (answer.body ? "Claude écrit…" : "Claude réfléchit…") }}
    </p>
    <p v-if="message.stopped" class="text-sm text-muted-foreground">Réponse arrêtée.</p>
    <p v-if="message.error" role="alert" class="text-sm text-destructive">{{ message.error }}</p>
    <ul
      v-if="!busy && answer.slugs.length"
      aria-label="Exercices cités"
      class="flex flex-col gap-1 border-t border-border pt-2"
    >
      <ExerciseLine v-for="s in answer.slugs" :key="s" :slug="s" />
    </ul>
    <button
      v-if="!busy && answer.body"
      type="button"
      class="hover-tint -ml-2 min-h-9 self-start rounded-lg px-2 text-sm font-semibold text-muted-foreground"
      data-testid="claude-copy"
      @click="copy"
    >
      {{ copied === "oui" ? "Copié" : copied === "non" ? "Copie impossible" : "Copier la réponse" }}
    </button>
  </div>
</template>
