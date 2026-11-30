<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const open = defineModel<boolean>("open", { required: true });
defineProps<{ sound: boolean; vibration: boolean }>();
const emit = defineEmits<{
  stop: [];
  adjust: [];
  previous: [];
  "toggle-sound": [];
  "toggle-vibration": [];
}>();

/** Un choix qui quitte le menu : on ferme d'abord, l'écran parent agit ensuite. */
function pick(e: "stop" | "adjust" | "previous"): void {
  open.value = false;
  if (e === "stop") emit("stop");
  else if (e === "adjust") emit("adjust");
  else emit("previous");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="player-menu"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-3 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <DialogTitle>Séance</DialogTitle>
      <DialogDescription class="sr-only"
        >Arrêter, ajuster, revenir, son et vibration.</DialogDescription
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
        <Button size="xl" variant="outline" @click="pick('adjust')">Ajuster la dose</Button>
        <Button size="xl" variant="outline" @click="pick('previous')">Exercice précédent</Button>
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
