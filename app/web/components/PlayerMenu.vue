<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetHandle from "./SheetHandle.vue";

const open = defineModel<boolean>("open", { required: true });
/** `adjustable` : réglage « Ajuster les doses sur le téléphone » (coupé par défaut). */
defineProps<{ sound: boolean; vibration: boolean; adjustable?: boolean; redoable?: boolean }>();
const emit = defineEmits<{
  stop: [];
  adjust: [];
  redo: [];
  notes: [];
  "toggle-sound": [];
  "toggle-vibration": [];
}>();

/** Un choix qui quitte le menu : on ferme d'abord, l'écran parent agit ensuite. */
function pick(e: "stop" | "adjust" | "notes" | "redo"): void {
  open.value = false;
  if (e === "stop") emit("stop");
  else if (e === "adjust") emit("adjust");
  else if (e === "redo") emit("redo");
  else emit("notes");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="player-menu"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>Séance</DialogTitle>
      <DialogDescription class="sr-only"
        >Arrêter la séance, relire ses notes, son et vibration.</DialogDescription
      >
      <div class="flex flex-col gap-3">
        <Button
          size="xl"
          variant="outline"
          class="h-auto min-h-12 flex-col gap-0 py-2"
          data-testid="menu-stop"
          @click="pick('stop')"
        >
          <span>Arrêter la séance</span>
          <span class="text-base font-normal text-muted-foreground"
            >Ce qui est fait est gardé.</span
          >
        </Button>
        <Button size="xl" variant="outline" data-testid="menu-notes" @click="pick('notes')">
          Notes de la séance
        </Button>
        <Button
          v-if="redoable"
          size="xl"
          variant="outline"
          data-testid="menu-redo"
          @click="pick('redo')"
        >
          Refaire cet exercice
        </Button>
        <Button v-if="adjustable" size="xl" variant="outline" @click="pick('adjust')">
          Ajuster la dose
        </Button>
        <Button size="xl" variant="outline" :aria-pressed="sound" @click="emit('toggle-sound')">
          Son : {{ sound ? "activé" : "coupé" }}
        </Button>
        <Button
          size="xl"
          variant="outline"
          :aria-pressed="vibration"
          @click="emit('toggle-vibration')"
        >
          Vibration : {{ vibration ? "activée" : "coupée" }}
        </Button>
        <Button size="xl" variant="ghost" @click="open = false">Reprendre</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
