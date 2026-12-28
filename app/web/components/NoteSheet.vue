<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import type { PhoneSpot, SpotSaid } from "../../domain/endroit-notes";
import { shortDate } from "../../domain/home";
import { HEALTH_LINE } from "../../domain/imprevu";
import { intensityText } from "../../domain/pain";
import { TREND_TEXT, TRENDS } from "../../domain/trend";
import PainScale from "./PainScale.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetActions from "./SheetActions.vue";
import SheetHandle from "./SheetHandle.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  note: string;
  pain?: number;
  /** Séance pas faite : pas de douleur à noter. */
  hidePain?: boolean;
  /** Note du jour, en texte, quand la feuille écrit une autre note. */
  dayNote?: string;
  /** Endroits du corps à proposer ; chacun a sa propre note. */
  spots?: PhoneSpot[];
}>();
type Said = { endroit: PhoneSpot; said: SpotSaid };
const emit = defineEmits<{ save: [{ note: string; pain?: number; spots?: Said[] }] }>();

const text = ref(props.note);
const pain = ref<number | null>(props.pain ?? null);
watch(open, (o) => {
  if (!o) return;
  text.value = props.note;
  pain.value = props.pain ?? null;
  painOpen.value = props.pain !== undefined;
  reset();
});

/** Ce qui est écrit pour chaque endroit ; rien de choisi = la note du jour. */
const drafts = ref<Record<string, SpotSaid>>({});
const picked = ref<string | null>(null);
function reset(): void {
  picked.value = null;
  drafts.value = {};
}
reset();
const spot = computed(() => props.spots?.find((s) => s.id === picked.value));
const draft = computed(() => (picked.value === null ? undefined : drafts.value[picked.value]));
const words = computed({
  get: () => draft.value?.text ?? text.value,
  set: (v: string) => {
    if (draft.value) draft.value.text = v;
    else text.value = v;
  },
});
/** Des mots tout juste écrits suivent l'endroit choisi ; une note déjà gardée reste où elle est. */
function pick(id: string): void {
  // Au toucher, pas à l'ouverture : les endroits peuvent arriver après la feuille.
  const said = props.spots?.find((s) => s.id === id)?.said;
  if (said) drafts.value[id] ??= { ...said };
  const saved = spot.value ? spot.value.said.text : props.note;
  const fresh = saved === "" ? words.value : "";
  const from = picked.value;
  picked.value = from === id ? null : id;
  void nextTick(() => details.value?.scrollIntoView?.({ block: "nearest" }));
  if (!fresh.trim() || words.value !== "") return;
  words.value = fresh;
  if (from === null) text.value = "";
  else drafts.value[from]!.text = "";
}
/** Au-delà de 3 : la ligne « consulter » se montre, même sur un petit écran. */
const alarming = computed(() => (pain.value ?? 0) > 3 || (draft.value?.intensity ?? 0) > 3);
const health = ref<HTMLElement | null>(null);
watch(alarming, (a) => {
  if (a) void nextTick(() => health.value?.scrollIntoView?.({ block: "nearest" }));
});

const details = ref<HTMLElement | null>(null);
const same = (a: SpotSaid, b: SpotSaid) =>
  a.text.trim() === b.text && a.trend === b.trend && a.intensity === b.intensity;

/** L'échelle prend de la place pour un geste rare : repliée tant qu'aucune douleur n'est notée. */
const painOpen = ref(props.pain !== undefined);
function clearPain(): void {
  pain.value = null;
  painOpen.value = false;
}

function save(): void {
  const spots = (props.spots ?? []).flatMap((endroit): Said[] => {
    const said = drafts.value[endroit.id];
    return !said || same(said, endroit.said) ? [] : [{ endroit, said: { ...said } }];
  });
  emit("save", {
    note: text.value.trim(),
    ...(pain.value !== null && { pain: pain.value }),
    ...(spots.length > 0 && { spots }),
  });
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="note-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-4 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
      :class="spots?.length ? 'flex h-[min(90dvh,47rem)] flex-col' : ''"
    >
      <SheetHandle />
      <DialogTitle>{{ note ? "Modifier la note" : "Ajouter une note" }}</DialogTitle>
      <DialogDescription class="sr-only">Un mot et, si besoin, la douleur.</DialogDescription>
      <div v-if="dayNote" data-testid="note-day" class="flex flex-col gap-1">
        <p class="section-label">Note du jour</p>
        <p class="text-base whitespace-pre-line">{{ dayNote }}</p>
      </div>
      <label class="flex flex-col gap-1">
        <span class="sr-only">Note</span>
        <textarea
          v-model="words"
          :rows="spots?.length ? 2 : 3"
          class="rounded-lg border border-border bg-background p-2 text-base"
        />
      </label>
      <template v-if="spots?.length">
        <div role="group" aria-label="Un endroit du corps">
          <p class="text-muted-foreground">Un endroit du corps, si besoin</p>
          <div class="mt-1 grid grid-cols-2 gap-2">
            <button
              v-for="s in spots"
              :key="s.id"
              type="button"
              :aria-pressed="picked === s.id"
              data-testid="note-spot"
              class="min-h-13 rounded-xl border border-border-strong px-3 py-1 text-left text-sm leading-tight font-semibold aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
              @click="pick(s.id)"
            >
              {{ s.titre }}
            </button>
          </div>
        </div>
        <div v-if="spot && draft" ref="details" class="flex flex-col gap-4 scroll-mb-24">
          <div role="group" aria-label="Par rapport à avant" class="flex flex-col gap-1">
            <p class="text-muted-foreground" data-testid="spot-before">
              {{
                spot.last
                  ? `Avant : ${intensityText(spot.last.intensite)} (${shortDate(spot.last.date)})`
                  : "Par rapport à avant"
              }}
            </p>
            <div class="grid grid-cols-3 gap-2">
              <button
                v-for="t in TRENDS"
                :key="t"
                type="button"
                :aria-pressed="draft.trend === t"
                :data-testid="`trend-${t}`"
                class="min-h-12 rounded-xl border border-border-strong font-semibold aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
                @click="draft.trend = draft.trend === t ? undefined : t"
              >
                {{ TREND_TEXT[t] }}
              </button>
            </div>
          </div>
          <PainScale
            :model-value="draft.intensity ?? null"
            label="Intensité de la douleur"
            @update:model-value="(v) => (draft!.intensity = v ?? undefined)"
          />
        </div>
      </template>
      <template v-if="!hidePain">
        <button
          v-if="!painOpen"
          type="button"
          data-testid="pain-open"
          class="min-h-12 self-start border-0 bg-transparent p-0 text-base underline underline-offset-4"
          @click="painOpen = true"
        >
          Signaler une douleur
        </button>
        <div v-else class="flex flex-col gap-2">
          <PainScale v-model="pain" />
          <Button type="button" variant="outline" size="xl" @click="clearPain"
            >Effacer la douleur</Button
          >
        </div>
      </template>
      <p v-if="alarming" ref="health" class="scroll-mb-24 text-muted-foreground">
        {{ HEALTH_LINE }}
      </p>
      <SheetActions
        :class="
          spots?.length ? 'sticky -bottom-4 z-10 -mx-4 mt-auto -mb-4 bg-surface px-4 py-3' : ''
        "
        @cancel="open = false"
      >
        <Button
          type="button"
          variant="default"
          size="primary-action"
          class="w-auto min-w-0 flex-1"
          @click="save"
          >Enregistrer</Button
        >
      </SheetActions>
    </DialogContent>
  </Dialog>
</template>
