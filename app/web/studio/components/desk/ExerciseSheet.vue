<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { itemLabel } from "../../../../domain/materiel";
import CueText from "../../../components/CueText.vue";
import RefList from "../RefList.vue";
import { useDesk } from "../../desk";
import { studioImageUrl, useStudioStore } from "../../store";
import { exerciseUsage } from "../../usage";

/** Fiche « ? » : lecture, à la place de la liste, qui reste montée derrière. */
const props = defineProps<{ slug: string }>();
const store = useStudioStore();
const desk = useDesk();

const studio = computed(() => toRaw(store.state!).studio);
const exercise = computed(() => studio.value.exercises.find((e) => e.slug === props.slug) ?? null);
const usage = computed(() => exerciseUsage(studio.value, props.slug));
const used = computed(() => [
  ...new Map(usage.value.seances.map((s) => [s.slug, s.title])).entries(),
]);
const mine = computed(() => usage.value.conseils.filter((c) => c.source === "moi"));
const items = computed(() =>
  exercise.value
    ? [...exercise.value.equipment, ...(exercise.value.needs ?? [])].map(itemLabel)
    : [],
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="exercise-sheet">
    <div class="flex h-12 shrink-0 items-center gap-1 pr-12 pl-2">
      <button
        type="button"
        class="hover-tint grid size-9 shrink-0 place-items-center rounded-full"
        aria-label="Retour à la liste"
        data-testid="sheet-back"
        @click="desk.sheet = null"
      >
        <ChevronLeft class="size-5" aria-hidden="true" />
      </button>
      <h2 class="truncate text-base font-bold">{{ exercise?.name ?? slug }}</h2>
    </div>
    <div v-if="exercise" class="min-h-0 flex-1 space-y-4 overflow-y-auto px-3.5 pb-6">
      <div class="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2">
        <figure v-for="p in exercise.postures" :key="p.image" class="rounded-xl bg-plate-paper p-1">
          <img
            :src="studioImageUrl(exercise, p.image)"
            :alt="p.label ?? ''"
            class="h-32 w-full object-contain"
          />
        </figure>
      </div>
      <Button
        class="w-full"
        size="xl"
        variant="outline"
        @click="desk.replacing ? desk.replaceWith(exercise) : desk.addExercise(exercise)"
      >
        {{ desk.replacing ? "Prendre celui-ci" : "Ajouter à la séance" }}
      </Button>
      <ul class="space-y-1.5 text-[15px]">
        <li v-for="c in exercise.cues" :key="c"><CueText :cue="c" /></li>
      </ul>
      <p v-if="items.length" class="text-sm"><strong>Matériel</strong> : {{ items.join(", ") }}</p>
      <section v-if="exercise.refs?.length" class="text-sm" data-testid="sheet-refs">
        <h3 class="font-bold">Références</h3>
        <RefList :refs="exercise.refs" sheet />
      </section>
      <section class="text-sm">
        <h3 class="font-bold">Utilisé dans</h3>
        <p v-if="used.length === 0" class="text-muted-foreground">Aucune séance.</p>
        <ul>
          <li v-for="[s, title] in used" :key="s">
            <RouterLink
              :to="{ name: 'studio-seance', params: { slug: s } }"
              class="inline-flex min-h-9 items-center underline underline-offset-4"
              >{{ title }}</RouterLink
            >
          </li>
        </ul>
      </section>
      <section class="text-sm">
        <h3 class="font-bold">Ma consigne</h3>
        <p v-for="c in mine" :key="c.slug">{{ c.text }}</p>
        <button
          type="button"
          class="min-h-9 font-semibold underline underline-offset-4"
          @click="desk.consigne = slug"
        >
          {{ mine.length ? "Modifier" : "En écrire une" }}
        </button>
      </section>
      <RouterLink
        v-if="desk.slug"
        :to="{
          name: 'studio-seance-exercise',
          params: { slug: desk.slug, exo: slug },
          query: { titre: desk.form?.title },
        }"
        class="hover-tint flex min-h-11 items-center justify-center rounded-xl border border-border font-semibold"
        data-testid="edit-exercise"
        >Modifier l'exercice</RouterLink
      >
    </div>
  </div>
</template>
