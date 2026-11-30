<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { HEALTH_LINE, type ImprevuOption } from "../../domain/imprevu";
import { IMPREVU_REASONS, IMPREVU_REASON_TEXT, type ImprevuReason } from "../../domain/journal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ options: (reason: ImprevuReason) => ImprevuOption[] }>();
const emit = defineEmits<{ choose: [{ reason: ImprevuReason; option: ImprevuOption }] }>();

/** Étape 1 : raison (null) ; étape 2 : choix proposés pour cette raison. */
const reason = ref<ImprevuReason | null>(null);
watch(open, (o) => {
  if (o) reason.value = null;
});
const choices = computed(() => (reason.value ? props.options(reason.value) : []));

function choose(option: ImprevuOption): void {
  if (!reason.value) return;
  emit("choose", { reason: reason.value, option });
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="imprevu-sheet"
      class="top-auto bottom-0 left-0 max-w-none translate-x-0 translate-y-0 gap-3 rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <DialogTitle>Imprévu</DialogTitle>
      <DialogDescription class="sr-only"
        >Choisir une raison, puis ce que devient la séance.</DialogDescription
      >
      <template v-if="reason === null">
        <div class="flex flex-col gap-3">
          <Button
            v-for="r in IMPREVU_REASONS"
            :key="r"
            size="xl"
            variant="outline"
            @click="reason = r"
          >
            {{ IMPREVU_REASON_TEXT[r] }}
          </Button>
        </div>
        <slot name="extra" />
        <Button size="xl" variant="secondary" @click="open = false">Fermer</Button>
      </template>
      <div v-else class="flex flex-col gap-3">
        <Button v-for="o in choices" :key="o.label" size="xl" variant="outline" @click="choose(o)">
          {{ o.label }}
        </Button>
        <p v-if="reason === 'health'" class="text-muted-foreground">{{ HEALTH_LINE }}</p>
        <Button size="xl" variant="secondary" @click="reason = null">Retour</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
