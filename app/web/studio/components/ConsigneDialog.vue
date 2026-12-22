<script setup lang="ts">
import { computed, ref, toRaw, watch } from "vue";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { CONSEIL_MAX } from "../../../domain/conseil";
import { deleteNote, saveNote } from "../api";
import { conseilPath, conseilPayload, conseilToForm, suggestSlug } from "../conseils";
import { useDesk } from "../desk";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** « Ma consigne » : conseils `source: moi` d'un exercice, deux au plus, écrits tout de suite. */
const MAX = 2;
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const today = useStudioToday();

type Line = { slug: string | null; base: string | null; text: string };
const lines = ref<Line[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const name = computed(
  () => studio.value?.exercises.find((e) => e.slug === desk.consigne)?.name ?? desk.consigne ?? "",
);
const mine = () =>
  (studio.value?.conseils ?? []).filter(
    (c) =>
      c.source === "moi" &&
      c.active &&
      "exercice" in c.anchor &&
      c.anchor.exercice === desk.consigne,
  );

function fill(): void {
  const found: Line[] = mine().map((c) => ({
    slug: c.slug,
    base: store.version(conseilPath(c.slug)),
    text: c.text,
  }));
  while (found.length < MAX) found.push({ slug: null, base: null, text: "" });
  lines.value = found;
}
watch(
  () => desk.consigne,
  (slug) => {
    error.value = null;
    if (slug) fill();
  },
  { immediate: true },
);

async function write(line: Line) {
  const text = line.text.trim();
  if (line.slug) {
    const old = studio.value!.conseils.find((c) => c.slug === line.slug);
    if (old && old.text === text) return null;
    if (!text) return deleteNote({ kind: "conseil", slug: line.slug, base: line.base ?? "" });
    const form = old ? conseilToForm(old) : null;
    if (!form) return null;
    return saveNote({
      kind: "conseil",
      slug: line.slug,
      base: line.base,
      ...conseilPayload({ ...form, text, date: today.value }),
    });
  }
  if (!text) return null;
  const anchor = { exercice: desk.consigne! };
  return saveNote({
    kind: "conseil",
    slug: suggestSlug(
      anchor,
      studio.value!.conseils.map((c) => c.slug),
    ),
    base: null,
    ...conseilPayload({
      text,
      source: "moi",
      kind: "exercice",
      target: desk.consigne!,
      date: today.value,
      ref: "",
      active: true,
      body: "",
    }),
  });
}

async function save(): Promise<void> {
  if (busy.value || !studio.value) return;
  busy.value = true;
  error.value = null;
  let changed = false;
  for (const line of lines.value) {
    const removed = line.slug !== null && !line.text.trim();
    const res = await write(line);
    if (!res) continue;
    if (!res.ok) {
      error.value = res.error;
      busy.value = false;
      return;
    }
    changed = true;
    store.apply(res.data);
    // Retirée : si la ligne suivante échoue, enregistrer à nouveau ne la retire pas deux fois.
    if (removed) Object.assign(line, { slug: null, base: null });
    else if (line.slug === null) {
      const known = new Set(lines.value.map((l) => l.slug));
      const made = mine().find((c) => !known.has(c.slug));
      if (made)
        Object.assign(line, { slug: made.slug, base: store.version(conseilPath(made.slug)) });
    }
  }
  busy.value = false;
  desk.consigne = null;
  if (changed) drafts.notify("Consigne enregistrée.");
}
</script>

<template>
  <Dialog :open="desk.consigne !== null" @update:open="(o) => !o && (desk.consigne = null)">
    <DialogContent class="sm:max-w-lg" data-testid="consigne-dialog">
      <DialogTitle class="pr-10">Ma consigne : {{ name }}</DialogTitle>
      <DialogDescription>
        Affichée chaque fois que tu fais cet exercice, dans toutes les séances. Deux au plus.
      </DialogDescription>
      <form class="space-y-3" @submit.prevent="save">
        <label
          v-for="(l, i) in lines"
          :key="i"
          class="flex flex-col gap-1 text-sm text-muted-foreground"
        >
          Consigne {{ i + 1 }}
          <input
            v-model="l.text"
            :maxlength="CONSEIL_MAX"
            class="h-11 rounded-xl border border-border-strong bg-background px-3 text-base text-foreground"
            :data-consigne="i"
          />
        </label>
        <p v-if="error" role="alert" class="text-sm text-destructive">{{ error }}</p>
        <DialogFooter>
          <Button type="button" variant="outline" size="lg" @click="desk.consigne = null">
            Annuler
          </Button>
          <Button type="submit" size="lg" :disabled="busy">Enregistrer</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
