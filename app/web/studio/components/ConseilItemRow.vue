<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { ConseilText } from "../../../domain/conseil";
import type { ConseilItem } from "../../../domain/proposition";
import { OUTCOME_LABELS } from "../propositions";

/** Une ligne de proposition conseil : ancre + texte (ou cible à désactiver), raison, décisions. */
const props = defineProps<{
  item: ConseilItem;
  /** Ancre lisible (nom de l'exercice, titre de la séance) ; vide pour `deactivate`. */
  anchor: string;
  /** Texte du conseil visé par `deactivate` (vide si introuvable). */
  targetText?: string;
  refs: string[];
  errors: string[];
  locked: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  decide: [decision: "accepted" | "modified" | "refused", final?: string];
}>();

const DECISION_LABELS = { accepted: "accepté", modified: "modifié", refused: "refusé" } as const;

const editing = ref(false);
const text = ref(props.item.final ?? props.item.text ?? "");
watch(
  () => [props.item.final, props.item.text],
  () => {
    text.value = props.item.final ?? props.item.text ?? "";
  },
);
const valid = computed(() => ConseilText.safeParse(text.value).success);
const same = computed(() => text.value === props.item.text);

function saveModified(): void {
  if (!valid.value || same.value) return;
  emit("decide", "modified", text.value);
  editing.value = false;
}
</script>

<template>
  <li class="flex flex-col gap-2 py-3" data-testid="conseil-item" :data-item="item.id">
    <p class="font-medium">
      <template v-if="item.action === 'deactivate'">
        <span class="rounded-md border border-border px-2 text-sm">désactiver</span>
        {{ item.target }}
        <span v-if="targetText" class="block" data-testid="target-text">{{ targetText }}</span>
      </template>
      <template v-else>
        <span class="text-sm text-muted-foreground">{{ anchor }}</span>
        <span class="block" data-testid="item-text">{{ item.text }}</span>
      </template>
    </p>
    <p class="text-sm text-muted-foreground">{{ item.why }}</p>
    <ul v-if="refs.length" class="text-sm text-muted-foreground">
      <li v-for="r in refs" :key="r">{{ r }}</li>
    </ul>
    <ul
      v-if="errors.length"
      class="list-disc pl-5 text-sm text-destructive"
      data-testid="item-error"
    >
      <li v-for="e in errors" :key="e">{{ e }}</li>
    </ul>

    <p v-if="item.decision" class="text-sm" data-testid="decision">
      Décision : {{ DECISION_LABELS[item.decision] }}
      <template v-if="item.final"> (« {{ item.final }} »)</template>
    </p>
    <p v-if="item.outcome" class="text-sm font-medium" data-testid="outcome">
      {{ OUTCOME_LABELS[item.outcome]
      }}<template v-if="item.outcomeNote"> — {{ item.outcomeNote }}</template>
    </p>

    <div v-if="!locked" class="flex flex-wrap gap-2">
      <Button
        type="button"
        :disabled="busy"
        data-action="accepted"
        @click="emit('decide', 'accepted')"
      >
        Accepter
      </Button>
      <Button
        v-if="item.action === 'add'"
        type="button"
        variant="outline"
        :disabled="busy"
        data-action="modify"
        @click="editing = !editing"
      >
        Modifier
      </Button>
      <Button
        type="button"
        variant="outline"
        :disabled="busy"
        data-action="refused"
        @click="emit('decide', 'refused')"
      >
        Refuser
      </Button>
    </div>
    <div v-if="editing && !locked" class="flex flex-col gap-2" data-testid="modify-form">
      <label :for="`mod-${item.id}`" class="text-sm text-muted-foreground">Texte du conseil</label>
      <input
        :id="`mod-${item.id}`"
        v-model="text"
        data-field="final"
        class="rounded-md border border-border bg-background px-2 py-1"
      />
      <p class="text-sm text-muted-foreground" data-testid="counter">{{ text.length }}/120</p>
      <p v-if="same" role="alert" data-testid="same-text" class="text-sm text-destructive">
        Texte identique à la proposition : accepter, ou changer le texte.
      </p>
      <Button
        type="button"
        class="self-start"
        :disabled="busy || !valid || same"
        data-action="save-modified"
        @click="saveModified"
      >
        Enregistrer le texte
      </Button>
    </div>
  </li>
</template>
