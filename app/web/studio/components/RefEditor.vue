<script setup lang="ts">
import { computed, nextTick, ref, toRaw, useId } from "vue";
import { Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { isWebUrl, refKey, REFS_MAX, type Ref } from "../../../domain/refs";
import { refChoices } from "../refs";
import { useStudioStore } from "../store";
import RefList from "./RefList.vue";

/** Trois liens au plus : coller une adresse, ou chercher dans le studio. */
const props = defineProps<{
  modelValue: readonly Ref[];
  /** `exercice:<slug>` ou `seance:<slug>` : ne se cite pas lui-même. */
  self?: string;
  webOnly?: boolean;
  sheet?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [Ref[]] }>();
const store = useStudioStore();
const id = useId();

const adding = ref(false);
const text = ref("");
const titre = ref("");
const input = ref<HTMLInputElement | null>(null);
const opener = ref<HTMLButtonElement | null>(null);

const full = computed(() => props.modelValue.length >= REFS_MAX);
const url = computed(() => (/^https?:\/\//i.test(text.value.trim()) ? text.value.trim() : null));
const problem = computed(() => {
  if (!url.value) return null;
  if (!isWebUrl(url.value)) return "Cette adresse n'est pas lisible.";
  return props.modelValue.some((r) => refKey(r) === url.value) ? "Ce lien est déjà là." : null;
});
const choices = computed(() =>
  store.state && adding.value && !url.value
    ? refChoices(text.value, toRaw(store.state), {
        refs: props.modelValue,
        self: props.self,
        webOnly: props.webOnly,
      })
    : [],
);

async function open(): Promise<void> {
  adding.value = true;
  await nextTick();
  input.value?.focus();
}
async function close(): Promise<void> {
  adding.value = false;
  text.value = "";
  titre.value = "";
  await nextTick();
  opener.value?.focus();
}
function add(r: Ref): void {
  if (full.value) return;
  emit("update:modelValue", [...props.modelValue, r]);
  void close();
}
function addUrl(): void {
  if (url.value && !problem.value && titre.value.trim())
    add({ titre: titre.value.trim(), url: url.value });
}
const remove = (key: string) =>
  emit(
    "update:modelValue",
    props.modelValue.filter((r) => refKey(r) !== key),
  );
const FIELD = "h-10 w-full rounded-lg border border-border-strong bg-background px-2 text-base";
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="ref-editor">
    <RefList :refs="modelValue" removable :sheet @remove="remove" />
    <div
      v-if="adding"
      class="flex flex-col gap-2 rounded-xl border border-border p-3"
      @keydown.esc.stop="close"
    >
      <label :for="`${id}-q`" class="text-sm text-muted-foreground">
        {{ webOnly ? "Colle une adresse" : "Colle une adresse, ou cherche dans le studio" }}
      </label>
      <input
        :id="`${id}-q`"
        ref="input"
        v-model="text"
        :class="FIELD"
        autocomplete="off"
        data-testid="ref-query"
        @keydown.enter.prevent="addUrl"
      />
      <template v-if="url">
        <p v-if="problem" class="text-sm text-destructive" role="alert">{{ problem }}</p>
        <label :for="`${id}-t`" class="text-sm text-muted-foreground">Titre à montrer</label>
        <input
          :id="`${id}-t`"
          v-model="titre"
          maxlength="80"
          :class="FIELD"
          data-testid="ref-title"
          @keydown.enter.prevent="addUrl"
        />
      </template>
      <ul v-else-if="choices.length" class="flex flex-col" data-testid="ref-choices">
        <li v-for="c in choices" :key="refKey(c.ref)">
          <button
            type="button"
            class="hover-tint flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm"
            @click="add(c.ref)"
          >
            <span class="min-w-0 flex-1 truncate font-semibold">{{ c.ref.titre }}</span>
            <span class="shrink-0 text-muted-foreground">{{ c.sub }}</span>
          </button>
        </li>
      </ul>
      <p v-else-if="text.trim()" class="text-sm text-muted-foreground">Rien à ce nom.</p>
      <div class="flex gap-2">
        <Button
          v-if="url"
          type="button"
          size="lg"
          variant="outline"
          :disabled="!!problem || !titre.trim()"
          data-testid="ref-add-url"
          @click="addUrl"
          >Ajouter ce lien</Button
        >
        <Button type="button" size="lg" variant="ghost" @click="close">Annuler</Button>
      </div>
    </div>
    <button
      v-else-if="!full"
      ref="opener"
      type="button"
      class="hover-tint flex h-9 items-center gap-2 self-start rounded-lg px-2 text-sm font-semibold"
      data-testid="ref-open"
      @click="open"
    >
      <Plus class="size-4" aria-hidden="true" /> Ajouter une référence
    </button>
    <p v-else class="text-sm text-muted-foreground">
      Trois références au plus : retires-en une pour en changer.
    </p>
  </div>
</template>
