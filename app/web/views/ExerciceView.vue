<script setup lang="ts">
import BodyMap from "@/components/BodyMap.vue";
import PostureFigure from "@/components/PostureFigure.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import { JOINT_LABELS, MUSCLE_LABELS } from "../../domain/body";
import { formatDose } from "../../domain/dose-view";
import { formatKit } from "../../domain/kit";
import type { MuscleRoles } from "../lib/body-map";
import { SEANCE_TYPE_LABEL } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

/** Fiche d'un exercice du catalogue importé : lecture seule (l'édition vit dans le studio). */
const route = useRoute();
const store = useAppStore();

const exo = computed(() => store.bundle?.exos.find((e) => e.slug === route.params.slug));
const sub = computed(() =>
  exo.value ? [SEANCE_TYPE_LABEL[exo.value.type], ...exo.value.zones].join(" · ") : "",
);
const dose = computed(() => {
  const e = exo.value;
  if (!e) return "";
  return e.doseNote ?? (e.dose ? formatDose(e.dose) : "");
});
const kit = computed(() => (exo.value ? formatKit(exo.value.equipment, exo.value.place) : ""));
const muscles = computed(() => {
  const m = exo.value?.muscles;
  return {
    principal: (m?.principal ?? []).map((x) => MUSCLE_LABELS[x]).join(", "),
    aide: (m?.aide ?? []).map((x) => MUSCLE_LABELS[x]).join(", "),
  };
});
const roles = computed((): MuscleRoles => {
  const m = exo.value?.muscles;
  return Object.fromEntries([
    ...(m?.aide ?? []).map((x) => [x, "aide"]),
    ...(m?.principal ?? []).map((x) => [x, "principal"]),
  ]);
});
const joints = computed(() => (exo.value?.joints ?? []).map((j) => JOINT_LABELS[j]).join(", "));
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader
      v-if="!exo"
      title="Exercice introuvable."
      sub="Il n'est pas dans le catalogue importé."
      :fallback="{ name: 'seances' }"
    />
    <template v-else>
      <ViewHeader :title="exo.name" :sub="sub" :fallback="{ name: 'seances' }" />

      <div
        v-if="exo.postures.length"
        data-testid="postures"
        class="grid gap-3"
        :class="exo.postures.length > 1 ? 'grid-cols-2' : 'grid-cols-1'"
      >
        <PostureFigure v-for="p in exo.postures" :key="p.image" :image="p.image" :label="p.label" />
      </div>

      <section v-if="exo.cues.length" data-testid="cues" class="flex flex-col gap-2">
        <h2 class="section-label">Consignes</h2>
        <ul class="flex list-disc flex-col gap-1 pl-5 text-lg">
          <li v-for="c in exo.cues" :key="c">{{ c }}</li>
        </ul>
      </section>

      <dl
        v-if="dose || kit || muscles.principal || muscles.aide || joints"
        class="flex flex-col gap-3 rounded-2xl bg-surface p-4"
      >
        <div v-if="dose" data-testid="exo-dose">
          <dt class="text-sm text-muted-foreground">Dose de départ</dt>
          <dd class="text-lg font-semibold first-letter:uppercase">{{ dose }}</dd>
        </div>
        <div v-if="kit" data-testid="exo-kit">
          <dt class="text-sm text-muted-foreground">À prévoir</dt>
          <dd class="text-lg first-letter:uppercase">{{ kit }}</dd>
        </div>
        <div v-if="muscles.principal || muscles.aide" data-testid="exo-muscles">
          <dt class="text-sm text-muted-foreground">Muscles</dt>
          <dd v-if="muscles.principal" class="text-lg first-letter:uppercase">
            {{ muscles.principal }}
          </dd>
          <dd v-if="muscles.aide" class="text-muted-foreground">En aide : {{ muscles.aide }}</dd>
          <dd class="-mx-2 mt-3"><BodyMap :roles="roles" /></dd>
        </div>
        <div v-if="joints" data-testid="exo-joints">
          <dt class="text-sm text-muted-foreground">Articulations</dt>
          <dd class="text-lg first-letter:uppercase">{{ joints }}</dd>
        </div>
      </dl>
    </template>
  </section>
</template>
