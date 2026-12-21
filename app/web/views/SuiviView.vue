<script setup lang="ts">
import { computed } from "vue";
import { ChevronDown, ChevronRight, NotebookPen } from "@lucide/vue";
import KeyTestTile from "@/components/KeyTestTile.vue";
import ListLink from "@/components/ListLink.vue";
import ReleveSheet from "@/components/ReleveSheet.vue";
import TestRow from "@/components/TestRow.vue";
import WeekTestRow from "@/components/WeekTestRow.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { levels } from "../../domain/depart";
import { keyTiles } from "../../domain/key-tests";
import { unreadText } from "../../domain/reponses";
import { repereGroups, repereViews, weekTest } from "../../domain/reperes";
import { useReleve } from "../composables/useReleve";
import { useReponses } from "../composables/useReponses";
import { useAppStore } from "../stores/app";

/**
 * Progrès (lot 21), page de premier niveau : le test de la semaine (feuille, sans signe), les
 * tests clés du programme, tous les tests par partie (ceux en pause repliés), puis Notes.
 * Le mois vit au Calendrier.
 */
const store = useAppStore();
const releve = useReleve();
const { unread } = useReponses();
const notesSub = computed(() => unreadText(unread.value.length) ?? undefined);

const week = computed(() =>
  weekTest({ bundle: store.bundle, entries: store.journal, today: store.today }),
);

const tiles = computed(() => keyTiles({ bundle: store.bundle, entries: store.journal }));
const programmeName = computed(() => store.bundle?.programme?.name ?? "");

const views = computed(() => repereViews(store.bundle?.reperes ?? [], store.journal, store.today));
const groups = computed(() => repereGroups(views.value));
const paused = computed(() => views.value.filter((v) => v.paused));
const levelOf = computed(
  () => new Map(levels(store.bundle?.reperes ?? [], store.journal).map((l) => [l.repere.slug, l])),
);

const sheetOpen = computed({
  get: () => !!releve.view.value,
  set: (o) => {
    if (!o) releve.close();
  },
});
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Progrès" root />

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>

    <template v-else>
      <section v-if="week" class="flex flex-col gap-2">
        <h2 class="section-label">Le test de la semaine</h2>
        <WeekTestRow :view="week" @open="releve.open(week)" />
      </section>

      <section v-if="tiles.length" data-testid="key-tests" class="flex flex-col gap-2">
        <h2 class="section-label">Tests clés · {{ programmeName }}</h2>
        <div class="grid grid-cols-2 gap-3">
          <KeyTestTile v-for="t in tiles" :key="t.repere.slug" :tile="t" />
        </div>
      </section>

      <p v-if="!views.length" class="text-muted-foreground">Aucun test pour l'instant.</p>
      <section v-else data-testid="all-tests" class="flex flex-col gap-4">
        <h2 class="section-label">Tous les tests</h2>
        <section
          v-for="g in groups"
          :key="g.part"
          :data-testid="`tests-${g.part}`"
          class="flex flex-col gap-2"
        >
          <h3 class="section-label">{{ g.title }}</h3>
          <TestRow
            v-for="v in g.views"
            :key="v.repere.slug"
            :view="v"
            v-bind="levelOf.get(v.repere.slug) ? { level: levelOf.get(v.repere.slug)! } : {}"
          />
        </section>

        <details v-if="paused.length" data-testid="tests-paused" class="group">
          <summary
            class="hover-tint flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-1 py-2 [&::-webkit-details-marker]:hidden"
          >
            <span class="section-label flex-1">En pause</span>
            <span class="text-sm text-muted-foreground">{{ paused.length }}</span>
            <ChevronDown
              class="size-5 shrink-0 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div class="flex flex-col gap-2 pt-2">
            <RouterLink
              v-for="v in paused"
              :key="v.repere.slug"
              :to="{ name: 'test', params: { slug: v.repere.slug } }"
              data-testid="paused-row"
              class="hover-tint flex min-h-12 items-center gap-3 rounded-2xl bg-surface p-3"
            >
              <span class="flex min-w-0 flex-1 flex-col justify-center">
                <span class="text-lg leading-tight font-semibold">{{ v.repere.label }}</span>
                <span class="text-sm text-muted-foreground">{{
                  v.repere.statusNote ?? "En pause."
                }}</span>
              </span>
              <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
            </RouterLink>
          </div>
        </details>
      </section>

      <ListLink
        data-testid="notes-row"
        :to="{ name: 'notes' }"
        title="Notes"
        :icon="NotebookPen"
        :sub="notesSub"
      />
    </template>

    <ReleveSheet
      v-if="releve.view.value"
      v-model:open="sheetOpen"
      :view="releve.view.value"
      :today="store.today"
      v-bind="releve.editing.value ? { editing: releve.editing.value } : {}"
      @save="releve.save"
      @remove="releve.remove"
    />
  </section>
</template>
