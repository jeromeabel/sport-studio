<script setup lang="ts">
import { computed, nextTick, onMounted, ref, toRaw, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { Button } from "@/components/ui/button";
import { MENU, MENU_ITEM } from "../components/desk/ui";
import { useDesk } from "../desk";
import { useIdeas } from "../idea-actions";
import {
  ideaKey,
  groupIdeas,
  isOld,
  openIdea,
  programmeBlockers,
  proposedProgramme,
  seanceBlockers,
  withProgramme,
  type Blocker,
} from "../ideas";
import { programmeFrontmatter } from "../programme";
import { draftForm, useProgrammeDrafts } from "../programme-drafts";
import { shortDate } from "../propositions";
import { seancePayload } from "../seance";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";
import ProgrammeDesk from "./ProgrammeDesk.vue";
import PropositionDetail from "./PropositionDetail.vue";
import SeanceDesk from "./SeanceDesk.vue";

/** Une idée du coach au centre, dans l'éditeur de ce qu'elle propose ; la réponse est en bas. */
const props = defineProps<{ slug: string | null }>();
const store = useStudioStore();
const ideas = useIdeas();
const desk = useDesk();
const programmes = useProgrammeDrafts();
const router = useRouter();
const today = useStudioToday();
const top = ref<HTMLElement | null>(null);
const listing = ref(false);

const state = computed(() => (store.state ? toRaw(store.state) : null));
const key = computed(() => ideaKey(props.slug ?? ""));
const idea = computed(() => {
  const p = props.slug ? openIdea(state.value, key.value) : null;
  return p?.kind === "seance" || p?.kind === "programme" ? p : null;
});
/** Suite d'un programme qui n'existe plus, ou déjà fini : il n'y a rien à montrer. */
const broken = computed(() => {
  if (idea.value?.kind !== "programme" || !state.value) return null;
  const r = proposedProgramme(idea.value, state.value.studio, today.value);
  return r.ok ? null : r.reason;
});
const blockers = computed<Blocker[]>(() => {
  const p = idea.value;
  if (!p || !state.value) return [];
  if (broken.value) return [{ text: broken.value }];
  if (p.kind === "seance") {
    if (desk.slug !== key.value || !desk.form) return [];
    const { variantOf, ...seance } = seancePayload(desk.form).data;
    const { variantOf: _before, ...rest } = p;
    const now = { ...rest, seance, ...(variantOf ? { variantOf } : {}) } as typeof p;
    return seanceBlockers(now, state.value.studio, desk.missing);
  }
  const draft = programmes.get(key.value)?.draft;
  if (!draft || !programmes.idea) return [];
  const now = withProgramme(
    p,
    programmeFrontmatter(draftForm(draft)),
    draft.plan,
    programmes.idea.fromWeek,
  );
  return programmeBlockers(props.slug!, now, state.value, today.value);
});
const entry = computed(() =>
  idea.value?.kind === "programme" ? programmes.get(key.value) : desk.entry,
);
/** Pourquoi « Je prends » attend, ou pourquoi il vient d'échouer. */
const reason = computed(() => {
  if (blockers.value.length > 0) return `À régler d'abord : ${blockers.value[0]!.text}`;
  if (entry.value?.conflict)
    return "La note a changé ailleurs : choisis en haut quelle version garder.";
  return ideas.error?.slug === props.slug ? ideas.error!.text : "";
});
const stuck = computed(
  () => blockers.value.length > 0 || !!entry.value?.conflict || !!entry.value?.saving || ideas.busy,
);

function show(b: Blocker): void {
  listing.value = false;
  if (!b.step) return;
  desk.shownStep = null;
  void nextTick(() => (desk.shownStep = b.step!));
}
/** L'idée d'après dans la liste, sinon la première, sinon les séances. */
function next(): void {
  const { recent, old } = groupIdeas(ideas.open, today.value);
  const list = [...recent, ...old].map((n) => n.slug);
  const at = list.indexOf(props.slug!);
  const to = list[at + 1] ?? list.find((s) => s !== props.slug);
  void router.push(
    to ? { name: "studio-proposition", params: { slug: to } } : { name: "studio-seances" },
  );
}
// Rouvrir une idée qu'on vient de refuser, c'est revenir dessus.
watch(
  () => props.slug,
  (slug) => slug && ideas.stay(slug),
  { immediate: true },
);
/** Toujours devant cette idée ? Partie ailleurs entre-temps, la personne n'est pas déplacée. */
function here(slug: string): boolean {
  const at = router.currentRoute.value;
  return at.name === "studio-proposition" && at.params.slug === slug;
}
async function take(): Promise<void> {
  if (stuck.value) return;
  const slug = props.slug!;
  const to = await ideas.take(slug);
  if (to && here(slug)) await router.push(to);
}
async function keep(): Promise<void> {
  const slug = props.slug!;
  if ((await ideas.keep(slug)) && here(slug)) next();
}
function refuse(): void {
  next();
  void ideas.refuse(props.slug!);
}
// Le bouton touché vient de disparaître avec l'idée d'avant : le clavier repart d'en haut.
onMounted(() => {
  if (document.activeElement === document.body) top.value?.focus({ preventScroll: true });
});
const link = "min-h-9 shrink-0 font-semibold whitespace-nowrap underline underline-offset-4";
</script>

<template>
  <div v-if="idea" class="flex h-full min-h-0 flex-col" data-testid="idea-desk">
    <div
      ref="top"
      tabindex="-1"
      role="group"
      aria-label="Idée du coach"
      class="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4 text-sm outline-none"
    >
      <p class="min-w-0 flex-1 truncate">
        Proposée le {{ shortDate(idea.date) }}
        <span v-if="isOld(idea, today)" class="text-state-caution" data-testid="old">
          · Ancienne : ton programme a pu changer</span
        >
      </p>
      <PopoverRoot v-if="blockers.length > 0" v-model:open="listing">
        <PopoverTrigger :class="link" class="text-state-caution" data-testid="blockers">
          {{ blockers.length }} point{{ blockers.length > 1 ? "s" : "" }} à régler
        </PopoverTrigger>
        <PopoverPortal>
          <PopoverContent align="end" :side-offset="4" :class="MENU" aria-label="Points à régler">
            <template v-for="(b, i) in blockers" :key="i">
              <RouterLink
                v-if="b.idea"
                :to="{ name: 'studio-proposition', params: { slug: b.idea } }"
                :class="MENU_ITEM"
                class="py-2 font-normal"
                data-testid="blocker"
                @click="listing = false"
                >{{ b.text }}</RouterLink
              >
              <button
                v-else-if="b.step"
                type="button"
                :class="MENU_ITEM"
                class="py-2 font-normal"
                data-testid="blocker"
                @click="show(b)"
              >
                {{ b.text }}
              </button>
              <p v-else class="px-2 py-2" data-testid="blocker">{{ b.text }}</p>
            </template>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
    </div>
    <div class="min-h-0 flex-1" :inert="ideas.busy">
      <p v-if="broken" class="p-6" data-testid="broken">
        Cette idée ne peut plus s'appliquer : {{ broken }}
      </p>
      <SeanceDesk v-else-if="idea.kind === 'seance'" :slug="key" />
      <ProgrammeDesk v-else :slug="key" />
    </div>
    <footer
      class="flex h-24 shrink-0 flex-col justify-center gap-1 border-t border-border px-4"
      data-testid="idea-bar"
    >
      <p
        id="idea-reason"
        role="status"
        class="h-5 truncate text-sm text-state-caution"
        :title="reason"
        data-testid="idea-reason"
      >
        {{ reason }}
      </p>
      <div class="flex items-center gap-2">
        <Button
          class="h-11 rounded-full px-6 aria-disabled:cursor-default aria-disabled:opacity-50"
          :aria-disabled="stuck"
          aria-describedby="idea-reason"
          data-testid="idea-take"
          @click="take"
          >{{ ideas.busy ? "Un instant…" : "Je prends" }}</Button
        >
        <Button
          variant="outline"
          class="h-11 rounded-full px-5"
          data-testid="idea-keep"
          @click="keep"
          >Garder pour plus tard</Button
        >
        <Button
          variant="ghost"
          class="ml-auto h-11 rounded-full px-5"
          :aria-disabled="ideas.busy"
          data-testid="idea-refuse"
          @click="!ideas.busy && refuse()"
          >Non merci</Button
        >
      </div>
    </footer>
  </div>
  <PropositionDetail v-else-if="slug" :slug="slug" />
  <p v-else class="p-6">
    {{
      store.state
        ? "Aucune idée en attente. Le coach en propose après la revue de la semaine."
        : "Chargement…"
    }}
  </p>
</template>
