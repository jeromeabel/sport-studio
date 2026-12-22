<script setup lang="ts">
import BodyMap from "@/components/BodyMap.vue";
import CueText from "@/components/CueText.vue";
import PostureFigure from "@/components/PostureFigure.vue";
import RefLinks from "@/components/RefLinks.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { computed } from "vue";
import { useRoute } from "vue-router";
import { JOINT_LABELS } from "../../domain/body";
import { formatDose } from "../../domain/dose-view";
import { formatKit } from "../../domain/kit";
import type { MuscleRoles } from "../lib/body-map";
import { SEANCE_TYPE_LABEL, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

/** Fiche d'un exercice du catalogue importé : lecture seule (l'édition vit dans le studio). */
const route = useRoute();
const store = useAppStore();

const exo = computed(() => store.bundle?.exos.find((e) => e.slug === route.params.slug));
const icon = computed(() => seanceIcon(exo.value?.type));
/** Deux images : côte à côte ; plus : la première en grand, les autres empilées à droite. */
const stacked = computed(() => (exo.value?.postures.length ?? 0) > 2);
const dose = computed(() => {
  const e = exo.value;
  if (!e) return "";
  return e.doseNote ?? (e.dose ? formatDose(e.dose) : "");
});
const kit = computed(() => (exo.value ? formatKit(exo.value.equipment, exo.value.place) : ""));
const hasMuscles = computed(
  () => !!(exo.value?.muscles?.principal.length || exo.value?.muscles?.aide.length),
);
const roles = computed((): MuscleRoles => {
  const m = exo.value?.muscles;
  return Object.fromEntries([
    ...(m?.aide ?? []).map((x) => [x, "aide"]),
    ...(m?.principal ?? []).map((x) => [x, "principal"]),
  ]);
});
const joints = computed(() => (exo.value?.joints ?? []).map((j) => JOINT_LABELS[j]));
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
      <ViewHeader :title="exo.name" :fallback="{ name: 'seances' }">
        <ul class="flex flex-wrap gap-2" data-testid="exo-chips">
          <li class="flex min-h-8 items-center gap-2 rounded-full bg-surface-2 px-3 text-base">
            <component :is="icon" class="size-4" aria-hidden="true" />
            {{ SEANCE_TYPE_LABEL[exo.type] }}
          </li>
          <li
            v-for="z in exo.zones"
            :key="z"
            class="flex min-h-8 items-center rounded-full border border-border px-3 text-base"
          >
            {{ z }}
          </li>
        </ul>
      </ViewHeader>

      <div
        v-if="exo.postures.length"
        data-testid="postures"
        class="grid gap-3"
        :class="
          stacked ? 'grid-cols-[2fr_1fr]' : exo.postures.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
        "
      >
        <PostureFigure
          v-for="(p, i) in exo.postures"
          :key="p.image"
          :image="p.image"
          :label="p.label"
          :class="stacked && i === 0 ? 'row-span-2' : ''"
        />
      </div>

      <dl v-if="dose || kit" class="flex gap-3">
        <div v-if="dose" data-testid="exo-dose" class="min-w-0 flex-1 rounded-2xl bg-surface p-4">
          <dt class="text-sm text-muted-foreground">Pour commencer</dt>
          <dd class="text-lg font-semibold first-letter:uppercase">{{ dose }}</dd>
        </div>
        <div v-if="kit" data-testid="exo-kit" class="min-w-0 flex-1 rounded-2xl bg-surface p-4">
          <dt class="text-sm text-muted-foreground">Matériel</dt>
          <dd class="text-lg font-semibold first-letter:uppercase">{{ kit }}</dd>
        </div>
      </dl>

      <section v-if="exo.cues.length" data-testid="cues" class="flex flex-col gap-2">
        <h2 class="section-label">Comment faire</h2>
        <ul class="flex list-disc flex-col gap-1 pl-5 text-lg">
          <li v-for="c in exo.cues" :key="c"><CueText :cue="c" /></li>
        </ul>
      </section>

      <section v-if="exo.variants?.length" data-testid="variants" class="flex flex-col gap-2">
        <h2 class="section-label">Variantes</h2>
        <ul class="flex list-disc flex-col gap-1 pl-5 text-lg">
          <li v-for="(v, i) in exo.variants" :key="i"><CueText :cue="v" /></li>
        </ul>
      </section>

      <section v-if="hasMuscles" data-testid="exo-muscles" class="flex flex-col gap-2">
        <h2 class="section-label">Muscles</h2>
        <div class="-mx-2 rounded-2xl bg-surface p-2"><BodyMap :roles="roles" /></div>
      </section>

      <section v-if="joints.length" data-testid="exo-joints" class="flex flex-col gap-2">
        <h2 class="section-label">Articulations</h2>
        <p class="flex flex-wrap gap-2">
          <span
            v-for="j in joints"
            :key="j"
            data-joint
            class="rounded-full border-2 border-joint px-3 py-1 text-base"
          >
            {{ j }}
          </span>
        </p>
      </section>

      <RefLinks :refs="exo.refs" />
    </template>
  </section>
</template>
