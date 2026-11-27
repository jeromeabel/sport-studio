<script setup lang="ts">
import { ref } from "vue";
import { Button } from "@/components/ui/button";
import { deepEqualDose, formatDose } from "../../../domain/dose-view";
import { allowedDecisions, type Decision, type PointItem } from "../../../domain/proposition";
import type { Dose } from "../../../domain/schema";
import { OUTCOME_LABELS, type ItemView } from "../propositions";
import DoseFields from "./DoseFields.vue";

/** Une ligne de point : étape, action, doses, raison, refs, et les gestes de décision. */
const props = defineProps<{ item: PointItem; view: ItemView; locked: boolean; busy: boolean }>();
const emit = defineEmits<{ decide: [decision: Decision, final?: Dose] }>();

const DECISION_LABELS: Record<Decision, string> = {
  accepted: "accepté",
  modified: "modifié",
  refused: "refusé",
  seen: "vu",
};

const editing = ref(false);
const dose = ref<Dose | undefined>(props.item.final ?? props.item.to);
const valid = ref(true);

const same = ref(false);

function saveModified(): void {
  if (!dose.value || !valid.value) return;
  same.value = deepEqualDose(props.item.from, dose.value);
  if (same.value) return;
  emit("decide", "modified", dose.value);
  editing.value = false;
}
</script>

<template>
  <li class="flex flex-col gap-2 py-3" data-testid="point-item" :data-item="item.id">
    <div class="flex flex-wrap items-baseline gap-2">
      <span class="font-medium">{{ view.stepLabel }}</span>
      <span class="text-sm text-muted-foreground">{{ view.seanceTitle }}</span>
      <span class="rounded-md border border-border px-2 text-sm">{{ view.action }}</span>
    </div>
    <p v-if="item.action === 'soignant'" class="text-sm">voir avec le soignant</p>
    <p v-else-if="view.from || view.to" class="text-sm" data-testid="doses">
      {{ view.from || "—" }}<template v-if="view.to"> → {{ view.to }}</template>
    </p>
    <p class="text-sm text-muted-foreground">{{ item.why }}</p>
    <ul v-if="view.refs.length" class="text-sm text-muted-foreground">
      <li v-for="r in view.refs" :key="r">{{ r }}</li>
    </ul>

    <p v-if="item.decision" class="text-sm" data-testid="decision">
      Décision : {{ DECISION_LABELS[item.decision] }}
      <template v-if="item.final"> ({{ formatDose(item.final) }})</template>
    </p>
    <p v-if="item.outcome" class="text-sm font-medium" data-testid="outcome">
      {{ OUTCOME_LABELS[item.outcome]
      }}<template v-if="item.outcomeNote"> — {{ item.outcomeNote }}</template>
    </p>

    <div v-if="!locked" class="flex flex-wrap gap-2">
      <template v-if="allowedDecisions(item.action).includes('seen')">
        <Button
          type="button"
          variant="outline"
          :disabled="busy"
          data-action="seen"
          @click="emit('decide', 'seen')"
        >
          Vu
        </Button>
      </template>
      <template v-else>
        <Button
          type="button"
          :disabled="busy"
          data-action="accepted"
          @click="emit('decide', 'accepted')"
        >
          Accepter
        </Button>
        <Button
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
      </template>
    </div>
    <div v-if="editing && !locked" class="flex flex-col gap-2" data-testid="modify-form">
      <DoseFields v-model="dose" @valid="valid = $event" @update:model-value="same = false" />
      <p v-if="same" role="alert" data-testid="same-dose" class="text-sm text-destructive">
        Dose identique à la dose actuelle : choisir une autre dose, ou refuser.
      </p>
      <Button
        type="button"
        class="self-start"
        :disabled="busy || !dose || !valid"
        data-action="save-modified"
        @click="saveModified"
      >
        Enregistrer la dose
      </Button>
    </div>
  </li>
</template>
