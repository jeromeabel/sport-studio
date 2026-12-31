<script setup lang="ts">
import SheetActions from "@/components/SheetActions.vue";
import SheetHandle from "@/components/SheetHandle.vue";
import { computed, ref, watch, type Component } from "vue";
import { useResizeObserver } from "@vueuse/core";
import type { Effort } from "../../domain/gestures";
import type { ParcoursList } from "../../domain/parcours";
import DistanceField from "./DistanceField.vue";
import Stepper from "./Stepper.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  label: string;
  icon: Component;
  minutes?: number;
  /** Entrée déjà écrite : elle s'enregistre ; une nouvelle « est faite ». */
  editing?: boolean;
  /** « Pas fait » possible : en texte seul, tout en bas, loin d'« Enregistrer ». */
  undoable?: boolean;
  /** Footing : la distance se note aussi, avec ses parcours s'il y en a. */
  distance?: { list?: ParcoursList; km?: number; route?: string; fresh?: boolean } | undefined;
}>();
const emit = defineEmits<{ save: [Effort]; undo: [] }>();

const DEFAULT_MINUTES = 30;
const field = ref<InstanceType<typeof DistanceField> | null>(null);
const minutes = ref(props.minutes ?? DEFAULT_MINUTES);
watch(open, (o) => {
  if (!o) return;
  minutes.value = props.minutes ?? DEFAULT_MINUTES;
});

/**
 * Le clavier du téléphone réduit la feuille : le champ touché reste sous les yeux. On observe la
 * feuille et non la fenêtre, dont l'évènement arrive avant la nouvelle hauteur en `dvh`.
 */
const body = ref<HTMLElement | null>(null);
const sheetEl = computed(
  () => body.value?.closest<HTMLElement>("[data-testid=activity-sheet]") ?? null,
);
useResizeObserver(sheetEl, () => {
  const el = document.activeElement;
  if (el?.matches("input, textarea") && sheetEl.value?.contains(el))
    el.scrollIntoView({ block: "center" });
});

function save(): void {
  const km = field.value?.read();
  if (km === null) return;
  emit("save", { durationMin: minutes.value, ...km });
  open.value = false;
}
function undo(): void {
  open.value = false;
  emit("undo");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="activity-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-4 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle class="flex items-center gap-2">
        <component :is="icon" class="size-6" aria-hidden="true" />
        {{ label }}
      </DialogTitle>
      <DialogDescription class="sr-only">{{
        distance ? "Durée et distance." : "Durée."
      }}</DialogDescription>
      <div ref="body" class="flex flex-col gap-4">
        <Stepper v-model="minutes" label="Durée" unit="min" :step="5" editable />
        <DistanceField
          v-if="distance"
          ref="field"
          :list="distance.list"
          :km="distance.km"
          :route="distance.route"
          :fresh="distance.fresh"
        />
      </div>
      <SheetActions @cancel="open = false">
        <Button
          type="button"
          variant="default"
          size="primary-action"
          class="w-auto min-w-0 flex-1"
          @click="save"
        >
          {{ editing ? "Enregistrer" : "Fait" }}
        </Button>
      </SheetActions>
      <button
        v-if="undoable"
        type="button"
        data-testid="activity-undo"
        class="mt-2 min-h-12 self-center justify-self-center px-4 text-base underline underline-offset-4"
        @click="undo"
      >
        Pas fait
      </button>
    </DialogContent>
  </Dialog>
</template>
