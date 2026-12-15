<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { ACTIVITIES, type Activity, type DayItem, type Seance } from "../../../domain/schema";
import { SEANCE_TYPE_LABEL } from "../../lib/seance-icons";
import type { DayPanelModel } from "../day";
import { ACTIVITY_LABELS } from "../programme";

/**
 * Panneau du jour (accueil et programme). N'écrit rien : il émet, l'hôte applique les changements
 * au `days` du bloc `model.blockIndex`. Le slot `bar` porte la barre de l'hôte.
 */
const props = defineProps<{
  model: DayPanelModel;
  seances: Seance[];
  /** Jour d'un bloc gardé (relecture d'une suite) : lu, pas modifié. */
  readonly?: boolean;
}>();
const emit = defineEmits<{
  close: [];
  "set-main": [slug: string];
  "add-optional": [item: DayItem];
  "remove-optional": [index: number];
  "set-note": [note: string];
  "open-seance": [slug: string];
}>();

const picking = ref(false);
const adding = ref(false);
const note = ref(props.model.note);
watch(
  () => props.model.note,
  (n) => (note.value = n),
);

const sortedSeances = computed(() =>
  [...props.seances].sort((a, b) => a.title.localeCompare(b.title, "fr")),
);

const typeLabel = (t?: string): string | undefined =>
  t ? SEANCE_TYPE_LABEL[t as keyof typeof SEANCE_TYPE_LABEL] : undefined;

function pick(slug: string): void {
  emit("set-main", slug);
  picking.value = false;
}

/** Choix « s:<slug> » (séance) ou « a:<activité> », comme la semaine type. */
function add(event: Event): void {
  const [kind, value] = (event.target as HTMLSelectElement).value.split(":") as [string, string];
  if (!value) return;
  emit(
    "add-optional",
    kind === "s"
      ? { seance: value }
      : { activity: value as Activity, label: ACTIVITY_LABELS[value as Activity] },
  );
  adding.value = false;
}
</script>

<template>
  <aside class="flex flex-col gap-4 p-6" data-testid="day-panel" aria-label="Panneau du jour">
    <header class="flex items-start justify-between gap-2">
      <div>
        <h2 class="text-lg font-semibold">{{ model.title }}</h2>
        <p class="text-sm text-muted-foreground">{{ model.subtitle }}</p>
      </div>
      <Button type="button" variant="ghost" size="sm" data-action="close" @click="emit('close')">
        Fermer le jour
      </Button>
    </header>

    <p v-if="readonly" class="text-sm text-muted-foreground" data-testid="day-readonly">
      Semaine déjà commencée : gardée telle quelle, non modifiable ici.
    </p>

    <section
      v-if="model.tests.length"
      class="flex flex-col gap-1"
      aria-labelledby="day-tests"
      data-testid="day-tests"
    >
      <h3 id="day-tests" class="text-sm font-semibold">Tests prévus</h3>
      <ul class="text-sm">
        <li v-for="t in model.tests" :key="t">{{ t }}</li>
      </ul>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="day-main">
      <h3 id="day-main" class="text-sm font-semibold">Séance principale · clé du jour</h3>
      <template v-if="model.main">
        <p>
          <span class="font-semibold">{{ model.main.title }}</span>
          <span class="text-sm text-muted-foreground">
            <template v-if="typeLabel(model.main.type)">
              · {{ typeLabel(model.main.type) }}</template
            >
            · {{ model.main.count }} {{ model.main.count > 1 ? "exercices" : "exercice" }}
          </span>
        </p>
        <h4 class="text-sm font-semibold">Dose de cette semaine</h4>
        <ul class="flex flex-col gap-1 text-sm" data-testid="doses">
          <li
            v-for="(d, i) in model.main.doses"
            :key="i"
            class="flex flex-wrap items-baseline gap-x-2"
          >
            <span>{{ d.label }}</span>
            <span v-if="d.dose" class="text-muted-foreground">{{ d.dose }}</span>
            <span v-if="d.changedBy" class="border border-border px-1 text-xs">
              bloc {{ d.changedBy }}
            </span>
            <span v-if="d.caution" class="border border-border px-1 text-xs">prudence</span>
            <span v-if="d.paused" class="border border-border px-1 text-xs">en pause</span>
          </li>
        </ul>
      </template>
      <p v-else-if="model.mainActivity" class="font-semibold">{{ model.mainActivity.label }}</p>
      <p v-else class="text-sm text-muted-foreground">Rien de prévu</p>
      <div class="flex flex-wrap gap-2">
        <Button
          v-if="!readonly"
          type="button"
          variant="outline"
          size="sm"
          data-action="change-main"
          @click="picking = !picking"
        >
          {{ model.main || model.mainActivity ? "Changer la séance" : "Choisir une séance" }}
        </Button>
        <Button
          v-if="model.main"
          type="button"
          variant="ghost"
          size="sm"
          data-action="open-seance"
          @click="emit('open-seance', model.main.slug)"
        >
          Ouvrir la séance
        </Button>
      </div>
      <ul
        v-if="picking && !readonly"
        class="flex max-h-48 flex-col overflow-y-auto border border-border p-1"
      >
        <li v-for="s in sortedSeances" :key="s.slug">
          <button
            type="button"
            :data-pick="s.slug"
            class="w-full rounded-md px-2 py-1 text-left hover:bg-surface"
            @click="pick(s.slug)"
          >
            {{ s.title }}
          </button>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-2" aria-labelledby="day-optionals">
      <h3 id="day-optionals" class="text-sm font-semibold">Optionnels</h3>
      <ul v-if="model.optionals.length" class="flex flex-col gap-1 text-sm">
        <li
          v-for="o in model.optionals"
          :key="o.index"
          class="flex items-center justify-between gap-2"
        >
          <span>{{ o.label }}</span>
          <Button
            v-if="!readonly"
            type="button"
            variant="ghost"
            size="xs"
            data-action="remove-optional"
            @click="emit('remove-optional', o.index)"
          >
            Retirer
          </Button>
        </li>
      </ul>
      <Button
        v-if="!readonly"
        type="button"
        variant="outline"
        size="sm"
        class="self-start"
        data-action="add-optional"
        @click="adding = !adding"
      >
        Ajouter un optionnel
      </Button>
      <select
        v-if="adding && !readonly"
        data-field="optional-choice"
        aria-label="Optionnel à ajouter"
        class="rounded-md border border-border bg-background px-2 py-1"
        @change="add"
      >
        <option value="">Choisir…</option>
        <optgroup label="Séances">
          <option v-for="s in seances" :key="s.slug" :value="`s:${s.slug}`">{{ s.title }}</option>
        </optgroup>
        <optgroup label="Activités">
          <option v-for="a in ACTIVITIES" :key="a" :value="`a:${a}`">
            {{ ACTIVITY_LABELS[a] }}
          </option>
        </optgroup>
      </select>
    </section>

    <section class="flex flex-col gap-2">
      <label for="day-note" class="text-sm font-semibold">Note du jour</label>
      <input
        id="day-note"
        v-model="note"
        type="text"
        data-field="note"
        :readonly="readonly"
        placeholder="Une ligne affichée sous la séance, au téléphone"
        class="rounded-md border border-border bg-background px-2 py-1"
        @change="emit('set-note', note)"
      />
    </section>

    <slot name="bar" />
  </aside>
</template>
