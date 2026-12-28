<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronDown, Pencil, Plus } from "@lucide/vue";
import {
  inWeek,
  monthMarks,
  noteState,
  type SpotNote,
  spotWeeks,
  type SpotWeek,
} from "../../../../domain/endroit-notes";
import type { Avis } from "../../../../domain/fiche";
import { PAIN_WORDS } from "../../../../domain/pain";
import { nearDate, spotWhen, tidy } from "../../profil-text";

/** Un endroit ouvert : ses douze derniers mois, ses notes, les avis. Chaque liste se replie. */
const props = defineProps<{
  precision?: string;
  /** La plus récente en premier. */
  notes: SpotNote[];
  avis: Avis[];
  today: string;
  /** Ce que le volet montre. */
  current: { note?: number; avis?: string };
}>();
const emit = defineEmits<{
  note: [index: number];
  addNote: [];
  avis: [id: string];
  addAvis: [];
}>();
const notesOpen = defineModel<boolean>("notesOpen", { required: true });
const avisOpen = defineModel<boolean>("avisOpen", { required: true });

/** Montrées d'abord ; une de plus ne vaut pas un bouton. */
const FIRST = 3;
const long = (n: number) => n > FIRST + 1;

const weeks = computed(() => spotWeeks(props.notes, props.today));
const months = computed(() => monthMarks(weeks.value));
const strip = computed(() => weeks.value.reduce((n, w) => n + (w.notes ? 1 : 0), 0) > FIRST);
const MONTHS = "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.".split(" ");
const monthName = (m: string) => MONTHS[Number(m.slice(5)) - 1];
const weekName = (w: SpotWeek) => `Semaine du ${nearDate(w.du, props.today)}`;
const weekTitle = (w: SpotWeek) =>
  `${weekName(w)} : ${w.notes ? `${w.notes} note${w.notes > 1 ? "s" : ""}` : "rien de noté"}${
    w.band === null ? "" : `, ${PAIN_WORDS[w.band].toLowerCase()}`
  }${w.digit === null ? "" : ` ${w.digit} sur 10`}`;

const picked = ref<string | null>(null);
const week = computed(() => weeks.value.find((w) => w.du === picked.value && w.notes > 0));
function pick(w: SpotWeek): void {
  picked.value = picked.value === w.du ? null : w.du;
  if (picked.value) notesOpen.value = true;
}
const allNotes = ref(false);
const shown = computed(() => {
  const w = week.value;
  if (w) return props.notes.filter((n) => inWeek(n, w));
  return allNotes.value || !long(props.notes.length) ? props.notes : props.notes.slice(0, FIRST);
});
function more(): void {
  if (week.value) picked.value = null;
  else allNotes.value = !allNotes.value;
}

const allAvis = ref(false);
const shownAvis = computed(() =>
  allAvis.value || !long(props.avis.length) ? props.avis : props.avis.slice(0, FIRST),
);
const quote = (a: Avis) => tidy(a.extraits.map((x) => `« ${x} »`).join(" […] ") || a.titre);
</script>

<template>
  <div class="detail">
    <p v-if="precision">{{ tidy(precision) }}</p>

    <div v-if="strip" data-testid="spot-weeks">
      <h4>Douze derniers mois</h4>
      <p class="scale muted" aria-hidden="true">
        <span v-for="b in [1, 2, 3, 4]" :key="b"
          ><i class="week" :class="`band-${b}`"></i>{{ PAIN_WORDS[b] }}</span
        ><span><i class="week noted"></i>Noté, sans intensité</span
        ><span><i class="week"></i>Rien de noté</span>
      </p>
      <div class="weeks">
        <template v-for="w in weeks" :key="w.du">
          <button
            v-if="w.notes"
            type="button"
            class="week"
            :class="w.band === null ? 'noted' : `band-${w.band}`"
            :aria-label="weekTitle(w)"
            :title="weekTitle(w)"
            :aria-pressed="week?.du === w.du"
            data-testid="spot-week"
            @click="pick(w)"
          >
            {{ w.digit }}
          </button>
          <i v-else class="week" :title="weekTitle(w)"></i>
        </template>
      </div>
      <div class="months muted" aria-hidden="true">
        <span v-for="m in months" :key="m.month" :style="{ gridColumnStart: m.at + 1 }">{{
          monthName(m.month)
        }}</span>
      </div>
    </div>

    <div>
      <div class="fold-bar">
        <h4>
          <button
            type="button"
            class="fold"
            :aria-expanded="notesOpen"
            data-testid="notes-fold"
            @click="notesOpen = !notesOpen"
          >
            {{ week ? weekName(week) : "Tes notes" }} · {{ week ? shown.length : notes.length }}
            <ChevronDown class="chevron" aria-hidden="true" />
          </button>
        </h4>
        <button type="button" class="pill" data-testid="note-add" @click="emit('addNote')">
          <Plus aria-hidden="true" />Noter
        </button>
      </div>
      <template v-if="notesOpen">
        <p v-if="!notes.length" class="muted">Rien de noté.</p>
        <ul :class="{ steady: long(notes.length) }">
          <li v-for="n in shown" :key="n.key">
            <component
              :is="n.index === null ? 'div' : 'button'"
              :type="n.index === null ? undefined : 'button'"
              class="note-row"
              :class="{ on: n.index !== null && n.index === current.note }"
              :aria-label="
                n.index === null ? undefined : `Modifier la note : ${spotWhen(n, today)}`
              "
              data-testid="spot-note"
              @click="n.index !== null && emit('note', n.index)"
            >
              <span class="muted">{{ spotWhen(n, today) }}</span>
              <span class="words">{{ tidy(n.texte ?? "") }}</span>
              <b>{{ noteState(n) }}</b>
              <Pencil v-if="n.index !== null" aria-hidden="true" />
              <span v-else class="muted from">Téléphone</span>
            </component>
          </li>
        </ul>
        <button
          v-if="week || long(notes.length)"
          type="button"
          class="more"
          data-testid="notes-more"
          :aria-expanded="week ? undefined : allNotes"
          @click="more"
        >
          {{
            week
              ? "‹ Revenir aux dernières notes"
              : allNotes
                ? "Seulement les dernières"
                : `Toutes les notes · ${notes.length}`
          }}
          <ChevronDown v-if="!week" class="chevron" aria-hidden="true" />
        </button>
      </template>
    </div>

    <div>
      <div class="fold-bar">
        <h4>
          <button
            type="button"
            class="fold"
            :aria-expanded="avisOpen"
            data-testid="avis-fold"
            @click="avisOpen = !avisOpen"
          >
            Avis des soignants · {{ avis.length }}
            <ChevronDown class="chevron" aria-hidden="true" />
          </button>
        </h4>
        <button type="button" class="pill" data-testid="avis-add" @click="emit('addAvis')">
          <Plus aria-hidden="true" />Ajouter un avis
        </button>
      </div>
      <template v-if="avisOpen">
        <p v-if="!avis.length" class="muted">Aucun avis noté.</p>
        <button
          v-for="a in shownAvis"
          :key="a.id"
          type="button"
          class="quote"
          :class="{ on: current.avis === a.id }"
          data-testid="quote"
          @click="emit('avis', a.id)"
        >
          {{ quote(a) }}
          <span class="muted block"
            >{{ a.qui }}, {{ a.date.toLowerCase() }} <u>Lire l'avis</u></span
          >
        </button>
        <button
          v-if="long(avis.length)"
          type="button"
          class="more"
          data-testid="avis-more"
          :aria-expanded="allAvis"
          @click="allAvis = !allAvis"
        >
          {{ allAvis ? "Seulement les derniers" : `Tous les avis · ${avis.length}` }}
          <ChevronDown class="chevron" aria-hidden="true" />
        </button>
      </template>
    </div>
  </div>
</template>
