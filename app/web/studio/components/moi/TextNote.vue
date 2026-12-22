<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { partText, renderNote, splitParts } from "../../../../domain/note-parts";
import { noteLabel, useMoi, type OpenEdit, type TextName } from "../../moi";
import { stripAccents } from "../../text";
import { useStudioToday } from "../../useStudioToday";
import MoiHead from "./MoiHead.vue";
import NoteBlocks from "./NoteBlocks.vue";

/** Note de texte par parties. `avis` : mots d'un soignant, recopiés, jamais retirés. */
const props = defineProps<{ name: TextName; summary: string; avis?: boolean }>();
const moi = useMoi();
const today = useStudioToday();
const root = ref<HTMLElement | null>(null);

const text = computed(() => moi.textNote(props.name)?.text ?? "");
const edit = computed(() => moi.edits[props.name]);
const parts = computed(() =>
  splitParts(text.value).map((p, index) => {
    const raw = partText(text.value, index);
    const blocks = renderNote(raw);
    const heading = blocks[0]?.type === "heading" ? blocks[0] : null;
    // Le titre de la note répète celui de l'écran.
    const own = (s: string) => stripAccents(s).toLowerCase();
    const repeats = p.level === 1 && own(p.title).startsWith(own(noteLabel(props.name)));
    return { index, title: p.title, heading, repeats, body: heading ? blocks.slice(1) : blocks };
  }),
);
const shown = computed(() => parts.value.filter((p) => !p.repeats || p.body.length > 0));
const openIndex = computed(() => {
  const e = edit.value;
  return e && (e.kind === "part" || e.kind === "line") ? e.index : null;
});

function start(e: OpenEdit): void {
  if (moi.isDirty(props.name)) {
    root.value?.querySelector<HTMLElement>("[data-edit] textarea, [data-edit] input")?.focus();
    return;
  }
  moi.open(props.name, e);
  void nextTick(() => {
    const el = root.value?.querySelector<HTMLElement>("[data-edit] [data-first]");
    el?.focus();
    el?.scrollIntoView?.({ block: "nearest" });
  });
}
const modify = (index: number) => {
  const t = partText(text.value, index);
  start({ kind: "part", index, text: t, was: t });
};
const dated = (index: number) => start({ kind: "line", index, date: today.value, text: "" });
const add = () =>
  start(
    props.avis
      ? { kind: "avis", date: today.value, who: "", text: "" }
      : { kind: "add", title: "", text: "" },
  );

const removes = computed(
  () => edit.value?.kind === "part" && edit.value.text.trim() === "" && !props.avis,
);
const blocked = computed(() => {
  const e = edit.value;
  if (!e) return null;
  if (e.kind === "add") return e.title.trim() ? null : "Donne un titre à la partie.";
  if (e.kind === "part")
    return props.avis && !e.text.trim() ? "Un avis se corrige, il ne se retire pas." : null;
  if (!e.date) return "Choisis une date.";
  if (e.kind === "avis" && !e.who.trim()) return "Écris de qui vient cet avis.";
  return e.text.trim() ? null : "Écris le texte.";
});
const save = () => !blocked.value && moi.save(props.name, "Note enregistrée.");
const small =
  "hover-tint min-h-9 rounded-lg px-2.5 text-sm font-semibold underline underline-offset-4";
const field = "mt-1 block w-full rounded-xl border border-border-strong bg-background px-3 py-2";
</script>

<template>
  <div ref="root" class="flex h-full flex-col">
    <MoiHead :name :summary />
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-24" data-testid="text-note">
      <p v-if="shown.length === 0 && !edit" class="text-muted-foreground">
        {{ avis ? "Aucun avis recopié." : "Rien d'écrit pour l'instant." }}
      </p>
      <section
        v-for="p in shown"
        :id="`part-${p.index}`"
        :key="p.index"
        class="mb-7 scroll-mt-4"
        :data-part="p.index"
      >
        <form
          v-if="edit?.kind === 'part' && openIndex === p.index"
          class="max-w-[75ch] rounded-2xl border border-accent p-4"
          data-edit
          @submit.prevent="save"
        >
          <p v-if="avis" class="mb-2" data-testid="avis-reminder">
            Corrige seulement la recopie : le texte doit rester celui du soignant.
          </p>
          <label class="block text-sm text-muted-foreground">
            {{ avis ? "Recopie mot pour mot" : "Texte de la partie" }}
            <textarea
              v-model="edit.text"
              :readonly="moi.saving"
              rows="12"
              :class="field"
              class="text-base text-foreground"
              data-first
            />
          </label>
          <div class="mt-3 flex items-center gap-2">
            <Button
              size="lg"
              type="submit"
              :aria-disabled="!!blocked || moi.saving"
              data-testid="save-part"
            >
              {{ removes ? "Retirer cette partie" : "Enregistrer" }}
            </Button>
            <Button size="lg" type="button" variant="ghost" @click="moi.open(name, null)"
              >Annuler</Button
            >
            <span v-if="blocked" class="text-sm text-state-caution">{{ blocked }}</span>
          </div>
        </form>
        <template v-else>
          <div class="mb-1 flex max-w-[75ch] flex-wrap items-center gap-x-2">
            <h2 class="min-w-0 flex-1 text-lg font-semibold">
              {{ p.heading && !p.repeats ? p.title : "" }}
            </h2>
            <button v-if="!avis" type="button" :class="small" @click="dated(p.index)">
              Ajouter une ligne datée
            </button>
            <button type="button" :class="small" data-testid="modify" @click="modify(p.index)">
              {{ avis ? "Corriger la recopie" : "Modifier" }}
            </button>
          </div>
          <NoteBlocks :blocks="p.body" />
          <form
            v-if="edit?.kind === 'line' && openIndex === p.index"
            class="mt-3 max-w-[75ch] rounded-2xl border border-accent p-4"
            data-edit
            @submit.prevent="save"
          >
            <div class="flex gap-3">
              <label class="shrink-0 text-sm text-muted-foreground"
                >Date
                <input
                  v-model="edit.date"
                  :readonly="moi.saving"
                  type="date"
                  :class="field"
                  class="text-base text-foreground"
              /></label>
              <label class="min-w-0 flex-1 text-sm text-muted-foreground"
                >Ligne
                <input
                  v-model="edit.text"
                  :readonly="moi.saving"
                  :class="field"
                  class="text-base text-foreground"
                  data-first
              /></label>
            </div>
            <div class="mt-3 flex items-center gap-2">
              <Button
                size="lg"
                type="submit"
                :aria-disabled="!!blocked || moi.saving"
                data-testid="save-part"
                >Enregistrer</Button
              >
              <Button size="lg" type="button" variant="ghost" @click="moi.open(name, null)"
                >Annuler</Button
              >
            </div>
          </form>
        </template>
      </section>

      <form
        v-if="edit?.kind === 'add' || edit?.kind === 'avis'"
        class="flex max-w-[75ch] flex-col gap-3 rounded-2xl border border-accent p-4"
        data-edit
        @submit.prevent="save"
      >
        <label v-if="edit.kind === 'add'" class="text-sm text-muted-foreground"
          >Titre
          <input
            v-model="edit.title"
            :readonly="moi.saving"
            :class="field"
            class="text-base text-foreground"
            data-first
            data-field="title"
        /></label>
        <div v-else class="flex gap-3">
          <label class="shrink-0 text-sm text-muted-foreground"
            >Date
            <input
              v-model="edit.date"
              :readonly="moi.saving"
              type="date"
              :class="field"
              class="text-base text-foreground"
          /></label>
          <label class="min-w-0 flex-1 text-sm text-muted-foreground"
            >Qui
            <input
              v-model="edit.who"
              :readonly="moi.saving"
              :class="field"
              class="text-base text-foreground"
              data-first
              data-field="who"
          /></label>
        </div>
        <label class="text-sm text-muted-foreground"
          >{{ avis ? "Recopie mot pour mot" : "Texte" }}
          <textarea
            v-model="edit.text"
            :readonly="moi.saving"
            rows="8"
            :class="field"
            class="text-base text-foreground"
            data-field="text"
          />
        </label>
        <div class="flex items-center gap-2">
          <Button
            size="lg"
            type="submit"
            :aria-disabled="!!blocked || moi.saving"
            data-testid="save-part"
            >Enregistrer</Button
          >
          <Button size="lg" type="button" variant="ghost" @click="moi.open(name, null)"
            >Annuler</Button
          >
          <span v-if="blocked && moi.isDirty(name)" class="text-sm text-state-caution">{{
            blocked
          }}</span>
        </div>
      </form>
      <button
        v-else
        type="button"
        class="hover-tint flex h-11 w-full max-w-[75ch] items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong text-sm font-semibold"
        data-testid="add-part"
        @click="add"
      >
        <Plus class="size-4" aria-hidden="true" />
        {{ avis ? "Ajouter un avis" : "Ajouter une partie" }}
      </button>
    </div>
  </div>
</template>
