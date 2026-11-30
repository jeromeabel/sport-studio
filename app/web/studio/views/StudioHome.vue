<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import { compile } from "../api";
import { studioClock, weekSummary } from "../programme";
import { openCount } from "../propositions";
import { useStudioStore } from "../store";
import { ddmmyyyy } from "../text";

const store = useStudioStore();
const compiling = ref(false);
const result = ref<{ ok: boolean; lines: string[] } | null>(null);
const today = studioClock.today();

// Copie brute : le domaine passe par `structuredClone`, que les proxys Vue refusent.
const week = computed(() => {
  if (!store.state) return null;
  const { programmes, seances } = toRaw(store.state).studio;
  return weekSummary(programmes, seances, today);
});
const open = computed(() => openCount(store.state?.propositions ?? []));

const size = (bytes: number) =>
  bytes < 1024 ? `${bytes} o` : `${(bytes / 1024).toFixed(1).replace(".", ",")} Ko`;
const dayMonth = (iso: string) => ddmmyyyy(iso).slice(0, 5);

async function run(): Promise<void> {
  compiling.value = true;
  const res = await compile();
  compiling.value = false;
  result.value = res.ok
    ? { ok: true, lines: [`bundle écrit : ${res.data.path} (${size(res.data.bytes)})`] }
    : { ok: false, lines: res.errors?.length ? res.errors : [res.error] };
}
</script>

<template>
  <section class="flex flex-col gap-6">
    <section class="flex flex-col gap-3" data-testid="this-week" aria-labelledby="sh-week">
      <h1 id="sh-week" class="text-xl font-semibold">Cette semaine</h1>
      <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
      <p v-else-if="!week" class="text-sm text-muted-foreground">
        Aucun programme.
        <RouterLink to="/studio/programmes/_nouveau" class="underline underline-offset-4">
          Créer un programme
        </RouterLink>
      </p>
      <template v-else>
        <p>
          <RouterLink
            :to="`/studio/programmes/${week.slug}`"
            class="font-medium underline underline-offset-4"
          >
            {{ week.name }}
          </RouterLink>
          <span class="text-muted-foreground" data-testid="week-status">
            ·
            <template v-if="week.phase === 'during'"
              >semaine {{ week.week }}/{{ week.of }}</template
            >
            <template v-else-if="week.phase === 'before'">
              commence le {{ ddmmyyyy(week.start) }}
            </template>
            <template v-else>terminé</template>
          </span>
        </p>
        <p v-if="week.goal" class="text-sm">Objectif : {{ week.goal }}</p>
        <ol v-if="week.days.length" class="grid grid-cols-7 gap-2" data-testid="week-days">
          <li
            v-for="d in week.days"
            :key="d.day"
            :data-day="d.day"
            :aria-current="d.date === today ? 'date' : undefined"
            :class="[
              'flex min-h-20 flex-col gap-1 rounded-md border border-border p-2 text-sm',
              { 'outline-2 -outline-offset-2 outline-primary': d.date === today },
            ]"
          >
            <span class="text-muted-foreground">{{ d.day }} {{ dayMonth(d.date) }}</span>
            <span v-if="d.key" class="font-semibold">{{ d.key }}</span>
            <span v-else class="text-muted-foreground">Repos</span>
            <span v-if="d.others" class="text-muted-foreground">+ {{ d.others }} optionnel(s)</span>
            <span v-if="d.changed" class="font-semibold">changé</span>
          </li>
        </ol>
        <p v-else class="text-sm">
          Programme terminé.
          <RouterLink
            :to="`/studio/programmes/_nouveau?suite=${week.slug}`"
            class="underline underline-offset-4"
          >
            Créer la suite
          </RouterLink>
        </p>
      </template>
    </section>

    <p v-if="store.state" data-testid="open-propositions">
      <RouterLink
        v-if="open > 0"
        to="/studio/propositions"
        class="font-medium underline underline-offset-4"
      >
        {{ open }} proposition(s) du coach à trancher
      </RouterLink>
      <span v-else class="text-sm text-muted-foreground">Aucune proposition à trancher.</span>
    </p>

    <div
      v-if="store.state && (store.state.errors.length > 0 || store.state.invalid.length > 0)"
      role="alert"
      class="border border-border p-3"
    >
      <p class="font-semibold">Erreurs dans les notes</p>
      <ul class="list-disc pl-5 text-sm">
        <li v-for="e in store.state.errors" :key="e">{{ e }}</li>
        <li v-for="i in store.state.invalid" :key="i.path">
          {{ i.path }} : {{ i.errors.join(" ; ") }}
        </li>
      </ul>
    </div>
    <p v-else-if="store.state" class="text-sm text-muted-foreground">
      Aucune erreur dans les notes.
    </p>

    <div class="flex flex-col items-start gap-3">
      <Button :disabled="compiling" @click="run">Compiler</Button>
      <div v-if="result" :role="result.ok ? 'status' : 'alert'" class="text-sm">
        <p v-for="l in result.lines" :key="l">{{ l }}</p>
      </div>
    </div>
  </section>
</template>
