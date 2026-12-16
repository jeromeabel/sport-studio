<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { adjustFields, adjustPreview, applyValues, type AdjustKey } from "../../domain/adjust";
import type { Dose } from "../../domain/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetHandle from "./SheetHandle.vue";
import Stepper from "./Stepper.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  label: string;
  /** Dose prévue (jamais l'ajustée). */
  planned: Dose;
  /** Dose appliquée aujourd'hui (prévue ou ajustée). */
  current: Dose;
  adjusted: boolean;
  /** Lecteur : « Cette fois » (par défaut) ou « Les prochaines fois aussi ». */
  scoped?: boolean;
}>();
const emit = defineEmits<{ validate: [Dose, "once" | "always"]; reset: [] }>();
const scope = ref<"once" | "always">("once");

const fields = computed(() => adjustFields(props.planned));
const values = ref<Partial<Record<AdjustKey, number>>>({});
const start = () => {
  const cur = adjustFields(props.current);
  values.value = Object.fromEntries(
    fields.value.map((f) => [f.key, cur.find((c) => c.key === f.key)?.value ?? f.value]),
  );
};
watch(
  open,
  (o) => {
    if (!o) return;
    start();
    scope.value = "once";
  },
  { immediate: true },
);

function validate(): void {
  emit("validate", result.value, props.scoped ? scope.value : "always");
  open.value = false;
}
function reset(): void {
  emit("reset");
  open.value = false;
}

const scopes = [
  { value: "once", label: "Cette fois" },
  { value: "always", label: "Les prochaines fois aussi" },
] as const;

const result = computed(() => applyValues(props.planned, values.value));
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="adjust-sheet"
      class="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 gap-4 rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>Ajuster : {{ label }}</DialogTitle>
      <DialogDescription v-if="scoped"
        >Pour cette séance, ou aussi les prochaines fois.</DialogDescription
      >
      <DialogDescription v-else
        >Sur ce téléphone, tant que le programme ne change pas cette dose.</DialogDescription
      >
      <Stepper
        v-for="f in fields"
        :key="f.key"
        :model-value="values[f.key] ?? f.value"
        :label="f.label"
        :step="f.step"
        :min="f.min"
        @update:model-value="values[f.key] = $event"
      />
      <p data-testid="adjust-preview" class="text-muted-foreground">
        {{ adjustPreview(planned, result) }}
      </p>
      <fieldset v-if="scoped" class="flex flex-col gap-1">
        <legend class="sr-only">Portée</legend>
        <label v-for="o in scopes" :key="o.value" class="flex min-h-12 items-center gap-3 text-lg">
          <input v-model="scope" type="radio" name="adjust-scope" :value="o.value" class="size-5" />
          {{ o.label }}
        </label>
      </fieldset>
      <Button size="xl" data-testid="adjust-validate" @click="validate"> Enregistrer </Button>
      <Button v-if="adjusted" size="xl" variant="outline" @click="reset">
        Rétablir la dose prévue
      </Button>
      <Button size="xl" variant="secondary" @click="open = false">Annuler</Button>
    </DialogContent>
  </Dialog>
</template>
