<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { useClaude } from "../../claude";
import { useScreen } from "../../useScreen";
import ClaudeAnswer from "./ClaudeAnswer.vue";

/**
 * Parler avec Claude à côté de ce qu'on modifie. Il lit et propose ; rien ne s'écrit d'ici. Le
 * profil n'est lu que si l'utilisateur le coche.
 */
const claude = useClaude();
const { screen, text } = useScreen();

const field = ref<HTMLTextAreaElement | null>(null);
const list = ref<HTMLElement | null>(null);
const last = computed(() => claude.messages.at(-1));

/** On suit la réponse, sauf si l'utilisateur est remonté lire. */
const NEAR = 60;
let follow = true;
function onScroll(): void {
  const l = list.value;
  if (l) follow = l.scrollHeight - l.scrollTop - l.clientHeight < NEAR;
}
const toEnd = async (): Promise<void> => {
  await nextTick();
  if (follow && list.value) list.value.scrollTop = list.value.scrollHeight;
};
watch(() => [last.value?.text, last.value?.step, claude.busy], toEnd);
onMounted(toEnd);

function send(): void {
  if (claude.busy || !claude.question.trim()) return;
  follow = true;
  void claude.ask(claude.question, text());
  field.value?.focus();
}
function onEnter(e: KeyboardEvent): void {
  if (e.shiftKey || e.isComposing) return;
  e.preventDefault();
  send();
}
function start(question: string): void {
  claude.question = question;
  field.value?.focus();
}
function restart(): void {
  claude.clear();
  field.value?.focus();
}
</script>

<template>
  <section aria-label="Claude" class="flex min-h-0 flex-1 flex-col" data-testid="claude-panel">
    <div
      ref="list"
      class="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4 [scrollbar-gutter:stable]"
      @scroll.passive="onScroll"
    >
      <div v-if="claude.messages.length === 0" class="flex flex-col gap-4">
        <div class="flex flex-col gap-1.5">
          <h2 class="text-base font-bold">Demande à Claude</h2>
          <p class="text-sm text-muted-foreground">
            Il connaît ton catalogue, tes séances, ton programme et tes références. Il propose, tu
            décides : il ne modifie rien.
          </p>
        </div>
        <ul class="flex flex-col" aria-label="Pour commencer">
          <li v-for="s in screen.starters" :key="s" class="border-t border-border last:border-b">
            <button
              type="button"
              class="hover-tint min-h-11 w-full py-2 text-left text-sm font-semibold"
              data-testid="claude-starter"
              @click="start(s)"
            >
              {{ s }}
            </button>
          </li>
        </ul>
      </div>
      <ol v-else class="flex flex-col gap-5" aria-label="Conversation">
        <li v-for="m in claude.messages" :key="m.id">
          <p
            v-if="m.who === 'moi'"
            class="ml-6 rounded-xl bg-surface-2 px-3 py-2 text-[15px] whitespace-pre-line"
          >
            {{ m.text }}
          </p>
          <ClaudeAnswer v-else :message="m" :busy="claude.busy && m.id === last?.id" />
        </li>
      </ol>
    </div>
    <p role="status" class="sr-only">
      {{ claude.busy ? "Claude répond." : claude.messages.length ? "Réponse terminée." : "" }}
    </p>
    <form
      class="flex shrink-0 flex-col gap-2 border-t border-border px-4 pt-3 pb-4"
      @submit.prevent="send"
    >
      <label for="claude-question" class="truncate text-sm text-muted-foreground">
        Claude voit {{ screen.label }}
      </label>
      <textarea
        id="claude-question"
        ref="field"
        v-model="claude.question"
        rows="2"
        maxlength="8000"
        class="field-sizing-content max-h-40 min-h-16 w-full resize-none rounded-lg border border-border-strong bg-background px-3 py-2 text-base"
        placeholder="Ta question"
        data-testid="claude-question"
        @keydown.enter="onEnter"
      />
      <label class="flex min-h-9 items-center gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          class="size-4.5 accent-primary"
          :checked="claude.profil || claude.shared"
          :disabled="claude.shared || claude.busy"
          data-testid="claude-profil"
          @change="claude.profil = ($event.target as HTMLInputElement).checked"
        />
        {{ claude.shared ? "Profil lu dans cette conversation" : "Avec mon profil et ma santé" }}
      </label>
      <div class="flex items-center gap-2">
        <Button
          v-if="claude.busy"
          type="button"
          size="lg"
          variant="outline"
          class="w-28"
          data-testid="claude-stop"
          @click="claude.stop()"
          >Arrêter</Button
        >
        <Button
          v-else
          type="submit"
          size="lg"
          variant="outline"
          class="w-28"
          :disabled="!claude.question.trim()"
          data-testid="claude-ask"
          >Demander</Button
        >
        <Button
          v-if="claude.messages.length"
          type="button"
          size="lg"
          variant="ghost"
          data-testid="claude-clear"
          @click="restart"
          >Nouvelle conversation</Button
        >
      </div>
      <p class="text-[13px] leading-snug text-muted-foreground">
        Ta question et ce qui est à l'écran partent chez Anthropic, par le Claude Code de cet
        ordinateur.
      </p>
    </form>
  </section>
</template>
