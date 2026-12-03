<script setup lang="ts">
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import type { PendingSeance } from "../../../domain/programme-proposition";
import type { ProgrammeProposition } from "../../../domain/proposition";

/**
 * Bandeau de relecture d'une proposition de programme : séances citées à relire d'abord, raison
 * d'un programme impossible, erreurs de la note enregistrée, répartition des objectifs (ids
 * seulement, jamais le texte du profil), sources ; « Refuser ». « Accepter » vit dans la barre.
 */
defineProps<{
  proposition: ProgrammeProposition;
  pending: PendingSeance[];
  /** `proposedProgramme` en échec : la raison. */
  failure: string | null;
  /** Erreurs croisées de la note enregistrée (sans le chemin). */
  errors: string[];
  busy: boolean;
}>();
const emit = defineEmits<{ refuse: [] }>();
</script>

<template>
  <section
    class="flex flex-col gap-3 rounded-md border border-border p-4"
    data-testid="programme-review"
    aria-labelledby="pr-review"
  >
    <h2 id="pr-review" class="sr-only">Relecture de la proposition</h2>
    <p class="text-sm">
      « Accepter » écrit le programme ; « Enregistrer » garde la proposition modifiée, à finir plus
      tard.
    </p>

    <div v-if="pending.length" role="alert" class="flex flex-col gap-1" data-testid="pending">
      <p class="font-semibold">Séances à relire d'abord</p>
      <ul class="list-disc pl-5 text-sm">
        <li v-for="s in pending" :key="s.proposition" :data-pending="s.state">
          <RouterLink
            v-if="s.state === 'a-relire'"
            :to="`/studio/propositions/${s.proposition}/seance`"
            class="font-semibold underline underline-offset-4"
            >{{ s.title }}</RouterLink
          >
          <template v-else-if="s.state === 'refusee-ou-renommee'">
            {{ s.title }} : séance refusée ou renommée — demander une révision au coach
          </template>
          <template v-else>{{ s.proposition }} : proposition introuvable</template>
        </li>
      </ul>
    </div>

    <p v-if="failure" role="alert" class="text-sm font-semibold" data-testid="review-failure">
      {{ failure }}
    </p>

    <div v-if="errors.length" role="alert" class="flex flex-col gap-1" data-testid="review-errors">
      <p class="text-sm font-semibold">À corriger avant d'accepter</p>
      <ul class="list-disc pl-5 text-sm text-destructive">
        <li v-for="e in errors" :key="e">{{ e }}</li>
      </ul>
    </div>

    <div v-if="proposition.repartition.length" class="flex flex-col gap-1">
      <p class="text-sm font-semibold">Répartition des objectifs</p>
      <ul class="list-disc pl-5 text-sm" data-testid="repartition">
        <li v-for="r in proposition.repartition" :key="r.objectif">
          {{ r.objectif }} — {{ r.ou.join(", ") }}
        </li>
      </ul>
    </div>

    <div v-if="proposition.sources.length" class="flex flex-col gap-1">
      <p class="text-sm font-semibold">Sources</p>
      <ul class="list-disc pl-5 text-sm" data-testid="sources">
        <li v-for="(s, i) in proposition.sources" :key="i">
          {{ s.text }}<span v-if="s.ref" class="text-muted-foreground"> · {{ s.ref }}</span>
        </li>
      </ul>
    </div>

    <Button
      type="button"
      variant="outline"
      class="self-start"
      :disabled="busy"
      data-action="refuse"
      @click="emit('refuse')"
    >
      Refuser
    </Button>
  </section>
</template>
