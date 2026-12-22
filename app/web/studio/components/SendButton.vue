<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { sendToPhone, type SendResult } from "../api";
import { sendIssue, type SendIssue } from "../send";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";

/** « Envoyer au téléphone » : enregistre si besoin, prépare, copie ; un seul envoi à la fois. */
const drafts = useSeanceDrafts();
const store = useStudioStore();

type Infeasible = Extract<SendResult, { code: "infeasible" }>["seances"];
type View =
  | { kind: "unsaved"; count: number }
  | { kind: "message"; title: string; text: string; retry: boolean }
  | { kind: "errors"; issues: SendIssue[] }
  | { kind: "infeasible"; seances: Infeasible };

const view = ref<View | null>(null);
const sending = ref(false);
const many = (n: number) =>
  n > 1 ? `${n} séances pas enregistrées.` : "1 séance pas enregistrée.";

const title = computed(() => {
  switch (view.value?.kind) {
    case "unsaved":
      return many(view.value.count);
    case "message":
      return view.value.title;
    case "errors":
      return "Rien n'est parti : à corriger d'abord";
    case "infeasible":
      return "Il te manque du matériel";
    default:
      return "";
  }
});

function start(): void {
  if (sending.value) return;
  const count = drafts.dirty.length;
  if (count > 0) view.value = { kind: "unsaved", count };
  else void send(false);
}

async function saveThenSend(): Promise<void> {
  if (sending.value) return;
  sending.value = true;
  const ok = await drafts.saveAll();
  sending.value = false;
  if (ok) return send(false);
  const slug = drafts.dirty[0];
  const name = (slug && drafts.entries[slug]?.draft.form.title) || "Une séance";
  view.value = {
    kind: "errors",
    issues: [
      {
        name,
        reason: "ne s'enregistre pas. Le détail est sur la séance.",
        to: slug ? `/studio/seances/${slug}` : null,
      },
    ],
  };
}

async function send(force: boolean): Promise<void> {
  if (sending.value) return;
  sending.value = true;
  view.value = null;
  const res = await sendToPhone(force);
  sending.value = false;
  if (!res.ok) {
    view.value = { kind: "message", title: "L'envoi a échoué", text: res.error, retry: true };
    return;
  }
  const r = res.data;
  if (r.code === "sent") drafts.notify("Envoyé. Ouvre l'appli et touche Importer.");
  else if (r.code === "busy") drafts.notify("Un envoi est déjà en cours.");
  else if (r.code === "no-phone") {
    view.value = {
      kind: "message",
      title: "Téléphone introuvable",
      text: "Branche-le, déverrouille-le, choisis « transfert de fichiers », puis recommence.",
      retry: true,
    };
  } else if (r.code === "errors") {
    const studio = store.state ? toRaw(store.state).studio : null;
    view.value = {
      kind: "errors",
      issues: r.errors.map((e) =>
        studio ? sendIssue(e, studio) : { name: e.path ?? "", reason: e.message, to: null },
      ),
    };
  } else view.value = { kind: "infeasible", seances: r.seances };
}
</script>

<template>
  <Button
    variant="outline"
    class="h-10 w-48"
    :aria-disabled="sending"
    data-testid="send"
    @click="start"
  >
    {{ sending ? "Envoi…" : "Envoyer au téléphone" }}
  </Button>
  <Dialog :open="view !== null" @update:open="(o) => !o && (view = null)">
    <DialogContent data-testid="send-dialog">
      <DialogTitle>{{ title }}</DialogTitle>
      <DialogDescription v-if="view?.kind === 'unsaved'">
        Enregistrer et envoyer ?
      </DialogDescription>
      <DialogDescription v-else-if="view?.kind === 'message'" role="alert">
        {{ view.text }}
      </DialogDescription>
      <template v-else-if="view?.kind === 'errors'">
        <DialogDescription class="sr-only">Notes à corriger avant l'envoi</DialogDescription>
        <ul role="alert" class="max-h-[50dvh] space-y-3 overflow-y-auto">
          <li v-for="(i, n) in view.issues" :key="n">
            <strong>{{ i.name }}</strong> : {{ i.reason }}
            <RouterLink
              v-if="i.to"
              :to="i.to"
              class="inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
              @click="view = null"
              >Corriger</RouterLink
            >
          </li>
        </ul>
      </template>
      <template v-else-if="view?.kind === 'infeasible'">
        <DialogDescription class="sr-only">Séances à revoir avant l'envoi</DialogDescription>
        <ul role="alert" class="max-h-[50dvh] space-y-3 overflow-y-auto">
          <li v-for="s in view.seances" :key="s.slug">
            <strong>{{ s.title }}</strong> demande : {{ s.missing.join(", ") }}.
            <RouterLink
              :to="{
                name: 'studio-seance',
                params: { slug: s.slug },
                query: { etape: s.step },
              }"
              class="inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
              @click="view = null"
              >Corriger</RouterLink
            >
          </li>
        </ul>
      </template>
      <DialogFooter>
        <Button variant="outline" size="lg" @click="view = null">
          {{ view?.kind === "errors" ? "Fermer" : "Annuler" }}
        </Button>
        <Button v-if="view?.kind === 'unsaved'" size="lg" @click="saveThenSend">
          Enregistrer et envoyer
        </Button>
        <Button v-else-if="view?.kind === 'message' && view.retry" size="lg" @click="send(false)">
          Recommencer
        </Button>
        <Button v-else-if="view?.kind === 'infeasible'" size="lg" @click="send(true)">
          Envoyer quand même
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
