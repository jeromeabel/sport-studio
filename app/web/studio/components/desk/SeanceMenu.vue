<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Ellipsis } from "@lucide/vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { SEANCE_TYPES, type SeanceType } from "../../../../domain/schema";
import { SEANCE_TYPE_LABEL } from "../../../lib/seance-icons";
import { deleteNote } from "../../api";
import { useDesk } from "../../desk";
import { useSeanceDrafts, type DeskEntry } from "../../seance-drafts";
import { programmesUsing, variantBases, variantsOf } from "../../seance";
import { useStudioStore } from "../../store";
import { DOTS, MENU, MENU_CHECK, MENU_FIELD, MENU_ITEM, MENU_LABEL } from "./ui";

/** Réglages de la séance entière, copie et suppression. */
const props = defineProps<{ entry: DeskEntry }>();
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const router = useRouter();
const open = ref(false);
const asking = ref(false);
const busy = ref(false);
const refused = ref<string | null>(null);

const form = computed(() => props.entry.draft.form);
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const materiel = computed(() => store.state?.materiel.state ?? "absent");
const bases = computed(() => (studio.value ? variantBases(studio.value, props.entry.slug) : []));
const isBase = computed(
  () => !!studio.value && variantsOf(studio.value, props.entry.slug).length > 0,
);

const checked = (e: Event): boolean => (e.target as HTMLInputElement).checked;
const val = (e: Event): string => (e.target as HTMLSelectElement).value;
const setType = (v: string): void =>
  desk.edit(({ type: _t, ...f }) => (v ? { ...f, type: v as SeanceType } : f));
const setBase = (v: string): void =>
  desk.edit(({ variantOf: _v, ...f }) => (v ? { ...f, variantOf: v } : f));

function copy(): void {
  open.value = false;
  desk.creating = { from: props.entry.slug };
}
function askDelete(): void {
  open.value = false;
  const names = studio.value
    ? programmesUsing(studio.value, props.entry.slug).map(
        (s) => studio.value!.programmes.find((p) => p.slug === s)?.name ?? s,
      )
    : [];
  refused.value = names.length
    ? `Le programme « ${names.join(" », « ")} » s'en sert. Retire-la d'abord du programme.`
    : isBase.value
      ? "Une autre séance en est la version légère."
      : null;
  asking.value = true;
}
async function remove(): Promise<void> {
  if (busy.value) return;
  const { slug, base } = props.entry;
  if (base !== null) {
    busy.value = true;
    const res = await deleteNote({ kind: "seance", slug, base });
    busy.value = false;
    if (!res.ok) {
      refused.value = [res.error, ...(res.usedBy ?? [])].join(" · ");
      return;
    }
    drafts.forget(slug);
    store.apply(res.data);
  } else drafts.forget(slug);
  asking.value = false;
  drafts.notify(`« ${form.value.title} » : supprimée.`);
  void router.replace({ name: "studio-seances" });
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger :class="DOTS" aria-label="Réglages de la séance" data-testid="seance-menu">
      <Ellipsis class="size-5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent align="end" :side-offset="4" :class="MENU" aria-label="Réglages de la séance">
        <label :class="MENU_LABEL">
          Type
          <select
            :class="MENU_FIELD"
            :value="form.type ?? ''"
            data-field="type"
            @change="setType(val($event))"
          >
            <option value="">Aucun</option>
            <option v-for="t in SEANCE_TYPES" :key="t" :value="t">
              {{ SEANCE_TYPE_LABEL[t] }}
            </option>
          </select>
        </label>
        <label v-if="materiel === 'ok'" :class="MENU_CHECK">
          <input
            type="checkbox"
            class="size-5 accent-primary"
            :checked="entry.draft.dehors"
            data-field="dehors"
            @change="drafts.edit(entry.slug, (d) => ({ ...d, dehors: checked($event) }))"
          />
          Se fait dehors
        </label>
        <p v-else class="px-1 py-1.5 text-sm text-muted-foreground">
          « Se fait dehors » :
          <RouterLink
            :to="{ name: 'studio-moi-note', params: { note: 'materiel' } }"
            class="inline-flex min-h-9 items-center underline underline-offset-4"
            data-testid="to-materiel"
            >{{
              materiel === "invalid"
                ? "ta note de matériel est illisible"
                : "décris d'abord ton matériel"
            }}</RouterLink
          >
        </p>
        <label :class="MENU_CHECK">
          <input
            type="checkbox"
            class="size-5 accent-primary"
            :checked="form.quick"
            :disabled="form.depart"
            data-field="quick"
            @change="
              desk.edit((f) => ({
                ...f,
                quick: checked($event),
                daily: f.daily && !checked($event),
              }))
            "
          />
          Pause bureau
        </label>
        <label :class="MENU_CHECK">
          <input
            type="checkbox"
            class="size-5 accent-primary"
            :checked="form.daily"
            :disabled="form.depart"
            data-field="daily"
            @change="
              desk.edit((f) => ({
                ...f,
                daily: checked($event),
                quick: f.quick && !checked($event),
              }))
            "
          />
          Chaque jour
        </label>
        <label :class="MENU_CHECK">
          <input
            type="checkbox"
            class="size-5 accent-primary"
            :checked="form.light"
            data-field="light"
            @change="desk.edit((f) => ({ ...f, light: checked($event) }))"
          />
          Séance légère
        </label>
        <label v-if="!isBase" :class="MENU_LABEL">
          Version légère de…
          <select
            :class="MENU_FIELD"
            :value="form.variantOf ?? ''"
            data-field="variantOf"
            @change="setBase(val($event))"
          >
            <option value="">Aucune</option>
            <option v-for="b in bases" :key="b.slug" :value="b.slug">{{ b.title }}</option>
          </select>
        </label>
        <label :class="MENU_LABEL">
          Note de la séance
          <textarea
            :value="form.body"
            rows="3"
            class="w-full rounded-lg border border-border-strong bg-background p-2 text-base text-foreground"
            data-field="body"
            @input="desk.edit((f) => ({ ...f, body: val($event) }), { merge: 'body' })"
          />
        </label>
        <div class="mt-1 border-t border-border pt-2">
          <button type="button" :class="MENU_ITEM" data-testid="copy" @click="copy">
            Copier la séance
          </button>
          <button type="button" :class="MENU_ITEM" data-testid="delete" @click="askDelete">
            Supprimer
          </button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
  <Dialog v-model:open="asking">
    <DialogContent data-testid="delete-dialog">
      <DialogTitle class="pr-10">
        {{ refused ? "Impossible de supprimer" : `Supprimer « ${form.title} » ?` }}
      </DialogTitle>
      <DialogDescription :role="refused ? 'alert' : undefined">
        {{ refused ?? "La note est effacée de l'ordinateur." }}
      </DialogDescription>
      <DialogFooter>
        <Button variant="outline" size="lg" @click="asking = false">
          {{ refused ? "Fermer" : "Garder" }}
        </Button>
        <Button v-if="!refused" size="lg" data-testid="delete-yes" @click="remove">
          Supprimer
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
