<script setup lang="ts">
import { computed, ref, toRaw, watch } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ProgrammeFrontmatter } from "../../../../domain/schema";
import { slugify } from "../../../../domain/studio-edit";
import { fromWeekType } from "../../../../domain/week-type";
import { addDays, mondayOptions, programmeEnd } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";
import { useStudioStore } from "../../store";
import { useStudioToday } from "../../useStudioToday";

/** Nouveau programme : une semaine vide, ou la semaine type d'un autre. Rien d'écrit avant Enregistrer. */
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const router = useRouter();
const today = useStudioToday();

const name = ref("");
const named = ref(false);
const start = ref("");
const weeks = ref(4);
const from = ref("");

const programmes = computed(() =>
  store.state
    ? [...toRaw(store.state).studio.programmes].sort((a, b) => b.start.localeCompare(a.start))
    : [],
);
const nextMonday = computed(() => {
  const day = new Date(`${today.value}T00:00:00Z`).getUTCDay();
  return addDays(today.value, (8 - day) % 7 || 7);
});
const mondays = computed(() => mondayOptions(today.value, start.value));
const draftOf = (slug: string) => drafts.peek(slug);

function pick(slug: string): void {
  from.value = slug;
  const d = slug ? draftOf(slug) : null;
  if (!named.value) name.value = d ? `${d.name}, suite` : "Nouveau programme";
  if (!d) return;
  weeks.value = d.plan.weeks;
  const end = programmeEnd({ start: d.start, weeks: d.plan.weeks });
  start.value = end > today.value ? end : nextMonday.value;
}
watch(
  () => drafts.creating,
  (c) => {
    if (!c) return;
    named.value = false;
    start.value = nextMonday.value;
    weeks.value = 4;
    pick(c.from ?? "");
  },
  { immediate: true },
);

const ready = computed(
  () =>
    slugify(name.value) !== "" &&
    start.value !== "" &&
    Number.isInteger(weeks.value) &&
    weeks.value >= 1 &&
    weeks.value <= 52,
);
function create(): void {
  if (!store.state || !ready.value) return;
  const source = from.value ? draftOf(from.value) : null;
  const plan = {
    weeks: weeks.value,
    type: source?.plan.type ?? {},
    exceptions: [],
    changes: [],
    tests: [],
  };
  const p: ProgrammeFrontmatter = {
    name: name.value.trim(),
    start: start.value,
    goal: source?.goal ?? "",
    rules: source?.rules ?? [],
    ...(source?.cles && { cles: source.cles }),
    ...fromWeekType(plan),
  };
  const taken = new Set([
    ...programmes.value.map((x) => x.slug),
    ...Object.keys(drafts.entries),
    ...store.state.invalid.map((n) => n.path.split("/").at(-1)!.replace(/\.md$/, "")),
  ]);
  const base = slugify(p.name);
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  drafts.create(slug, p);
  drafts.creating = null;
  void router.push({ name: "studio-programme", params: { slug } });
}
const field =
  "h-11 rounded-xl border border-border-strong bg-background px-3 text-base text-foreground";
const label = "flex min-w-0 flex-col gap-1 text-sm text-muted-foreground";
</script>

<template>
  <Dialog :open="drafts.creating !== null" @update:open="(o) => !o && (drafts.creating = null)">
    <DialogContent data-testid="new-programme-dialog">
      <div>
        <DialogTitle>Nouveau programme</DialogTitle>
        <DialogDescription>Une semaine type, répétée le temps que tu choisis.</DialogDescription>
      </div>
      <form class="grid grid-cols-2 gap-3" @submit.prevent="create">
        <label v-if="programmes.length > 0" :class="label" class="col-span-2">
          Partir de
          <select
            :value="from"
            :class="field"
            data-testid="new-from"
            @change="pick(($event.target as HTMLSelectElement).value)"
          >
            <option value="">Une semaine vide</option>
            <option v-for="p in programmes" :key="p.slug" :value="p.slug">
              La semaine type de « {{ p.name }} »
            </option>
          </select>
        </label>
        <label :class="label" class="col-span-2">
          Nom
          <input v-model="name" :class="field" data-testid="new-name" @input="named = true" />
        </label>
        <label :class="label">
          Début
          <select v-model="start" :class="field" data-testid="new-start">
            <option v-for="m in mondays" :key="m.value" :value="m.value">{{ m.label }}</option>
          </select>
        </label>
        <label :class="label">
          Semaines
          <input
            v-model.number="weeks"
            type="number"
            min="1"
            max="52"
            :class="field"
            data-testid="new-weeks"
          />
        </label>
        <Button
          type="submit"
          size="xl"
          class="col-span-2 justify-self-end"
          :disabled="!ready"
          data-testid="new-create"
          >Créer</Button
        >
      </form>
    </DialogContent>
  </Dialog>
</template>
