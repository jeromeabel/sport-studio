<script setup lang="ts">
import { computed, toRaw } from "vue";
import { X } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { DAYS, type Day, type ProgrammeTest } from "../../../../domain/schema";
import { DAY_NAME } from "../../programme";
import { useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { useStudioStore } from "../../store";
import { MENU_FIELD } from "../desk/ui";

/** Tests clés montrés dans Progrès, et tests prévus un jour donné. */
const props = defineProps<{ entry: ProgrammeEntry }>();
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const KEYS_MAX = 4;

const reperes = computed(() => toRaw(store.state!).studio.reperes ?? []);
const active = computed(() => reperes.value.filter((r) => r.status !== "paused"));
const keys = computed(() => props.entry.draft.cles ?? []);
/** Un test clé en pause ou disparu reste montré : on doit pouvoir le retirer. */
const choices = computed(() => [
  ...active.value.map((r) => ({ slug: r.slug, label: r.label })),
  ...keys.value
    .filter((k) => !active.value.some((r) => r.slug === k))
    .map((k) => ({
      slug: k,
      label: reperes.value.find((r) => r.slug === k)?.label ?? "Test supprimé",
    })),
]);
function toggle(slug: string): void {
  const next = keys.value.includes(slug)
    ? keys.value.filter((k) => k !== slug)
    : [...keys.value, slug];
  drafts.edit(({ cles: _c, ...d }) => (next.length > 0 ? { ...d, cles: next } : d));
}

const plan = computed(() => props.entry.draft.plan);
const tests = computed(() => plan.value.tests);
const setTests = (next: ProgrammeTest[], toast?: string): void =>
  drafts.editPlan((w) => ({ ...w, tests: next }), toast ? { toast } : undefined);
const change = (n: number, c: Partial<ProgrammeTest>): void =>
  setTests(tests.value.map((t, i) => (i === n ? { ...t, ...c } : t)));
/** Premier jour libre : un test par jour, deux par semaine. */
const free = computed(() => {
  for (let week = 1; week <= plan.value.weeks; week++) {
    const taken = tests.value.filter((t) => t.week === week);
    if (taken.length >= 2) continue;
    const day = DAYS.find((d) => !taken.some((t) => t.day === d));
    if (day) return { week, day };
  }
  return null;
});
function add(): void {
  const first = active.value[0];
  if (free.value && first) setTests([...tests.value, { ...free.value, repere: first.slug }]);
}
const value = (e: Event): string => (e.target as HTMLSelectElement).value;
</script>

<template>
  <p v-if="choices.length === 0" class="px-1 text-sm text-muted-foreground">
    Aucun test encore : ils se créent dans « Moi ».
  </p>
  <template v-else>
    <h3 class="px-1 text-sm text-muted-foreground">
      Tests clés, montrés dans Progrès (de 2 à {{ KEYS_MAX }}, ou aucun)
    </h3>
    <div class="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Tests clés">
      <button
        v-for="r in choices"
        :key="r.slug"
        type="button"
        class="min-h-9 rounded-full border border-border px-3 text-sm disabled:opacity-50 aria-pressed:bg-select aria-pressed:text-select-foreground"
        :aria-pressed="keys.includes(r.slug)"
        :disabled="!keys.includes(r.slug) && keys.length >= KEYS_MAX"
        :data-key="r.slug"
        @click="toggle(r.slug)"
      >
        {{ r.label }}
      </button>
    </div>
    <h3 class="mt-4 px-1 text-sm text-muted-foreground">
      Tests prévus (un par jour, deux par semaine au plus)
    </h3>
    <ul>
      <li
        v-for="(t, n) in tests"
        :key="n"
        class="mt-1.5 flex items-center gap-2"
        data-testid="test"
      >
        <select
          :value="t.repere"
          :class="MENU_FIELD"
          class="min-w-0 flex-1"
          :aria-label="`Test prévu ${n + 1}`"
          @change="change(n, { repere: value($event) })"
        >
          <option v-if="!active.some((r) => r.slug === t.repere)" :value="t.repere">
            {{ reperes.find((r) => r.slug === t.repere)?.label ?? "Test supprimé" }}
          </option>
          <option v-for="r in active" :key="r.slug" :value="r.slug">{{ r.label }}</option>
        </select>
        <select
          :value="t.week"
          :class="MENU_FIELD"
          class="max-w-36"
          :aria-label="`Semaine du test ${n + 1}`"
          @change="change(n, { week: Number(value($event)) })"
        >
          <option v-for="w in plan.weeks" :key="w" :value="w">semaine {{ w }}</option>
        </select>
        <select
          :value="t.day"
          :class="MENU_FIELD"
          class="max-w-32"
          :aria-label="`Jour du test ${n + 1}`"
          @change="change(n, { day: value($event) as Day })"
        >
          <option v-for="d in DAYS" :key="d" :value="d">{{ DAY_NAME[d] }}</option>
        </select>
        <button
          type="button"
          class="hover-tint grid size-9 shrink-0 place-items-center rounded-lg"
          :aria-label="`Retirer le test ${n + 1}`"
          @click="
            setTests(
              tests.filter((_, i) => i !== n),
              'Test retiré.',
            )
          "
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <Button
      variant="outline"
      size="lg"
      class="mt-2"
      :disabled="!free || active.length === 0"
      data-testid="test-add"
      @click="add"
      >Ajouter un test</Button
    >
  </template>
</template>
