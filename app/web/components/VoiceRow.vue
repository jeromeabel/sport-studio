<script setup lang="ts">
/** Réglage « Voix » (lot 24) : absent, avec sa raison, si l'appareil n'a pas de voix française. */
import { Button } from "@/components/ui/button";
import SwitchRow from "@/components/SwitchRow.vue";
import { useVoice } from "../composables/useVoice";

const { enabled, status, failed, preview } = useVoice();
</script>

<template>
  <SwitchRow
    v-if="status === 'ready'"
    v-model="enabled"
    label="Voix"
    hint="Dit l'exercice, la dose, le côté, le repos et la suite"
    data-testid="voice"
  />
  <div v-else class="flex min-h-14 flex-col justify-center px-4 py-2" data-testid="voice-absent">
    <p>Voix</p>
    <p class="text-sm text-muted-foreground">
      {{
        status === "searching"
          ? "Recherche d'une voix française…"
          : "Pas de voix française sur cet appareil. Elle s'ajoute dans ses réglages, à « Synthèse vocale »."
      }}
    </p>
  </div>
  <div
    v-if="status === 'ready' && enabled"
    class="flex flex-col gap-2 px-4 py-3"
    data-testid="voice-help"
  >
    <Button variant="outline" size="xl" data-testid="voice-try" @click="preview">
      Essayer la voix
    </Button>
    <p class="text-sm text-muted-foreground">
      L'appareil dit que cette voix marche sans réseau ; l'appli ne peut pas le vérifier. Pour en
      être sûr, essaie-la en mode avion.
    </p>
    <p v-if="failed" role="alert" class="text-sm">
      L'appareil n'a pas pu parler. La séance marche quand même, avec les bips.
    </p>
  </div>
</template>
