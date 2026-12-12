import { z } from "zod";

/**
 * Document de retours rapides : des choix à trancher, chacun avec son contexte, ses images et ses
 * options. `questions.json` → page HTML autonome → `reponses.json`.
 */
const id = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, "identifiant en minuscules, chiffres et tirets");
const image = z.object({ src: z.string().min(1), label: z.string().optional() }).strict();

const Option = z.object({ id, label: z.string().min(1), detail: z.string().optional() }).strict();

const Question = z
  .object({
    id,
    /** Titre de section ; les questions d'un même groupe se suivent. */
    group: z.string().optional(),
    question: z.string().min(1),
    /** Pourquoi la question se pose, en une ou deux phrases. */
    why: z.string().optional(),
    /** Où agir ensuite : fichiers, constantes, notes. */
    context: z.array(z.string()).default([]),
    images: z.array(image).default([]),
    /** Sans options : « Ça me va » / « À corriger ». */
    options: z.array(Option).default([]),
    /** Plusieurs réponses possibles. */
    multiple: z.boolean().default(false),
    /** Option déjà en place : la garder ne demande aucun travail. */
    current: z.string().optional(),
  })
  .strict();

type RetoursOption = z.infer<typeof Option>;

export const DEFAULT_OPTIONS: RetoursOption[] = [
  { id: "ok", label: "Ça me va" },
  { id: "corriger", label: "À corriger" },
];

export const RetoursQuestions = z
  .object({
    title: z.string().min(1),
    date: z.iso.date(),
    intro: z.string().optional(),
    items: z.array(Question).min(1),
  })
  .strict()
  .superRefine((doc, ctx) => {
    const seen = new Set<string>();
    doc.items.forEach((q, i) => {
      if (seen.has(q.id))
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "id"],
          message: `« ${q.id} » en double`,
        });
      seen.add(q.id);
      const ids = optionsOf(q).map((o) => o.id);
      if (new Set(ids).size !== ids.length)
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "options"],
          message: "option en double",
        });
      if (q.current !== undefined && !ids.includes(q.current))
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "current"],
          message: `option inconnue : ${q.current}`,
        });
    });
  });
export type RetoursQuestions = z.infer<typeof RetoursQuestions>;
export type RetoursQuestion = RetoursQuestions["items"][number];

export function optionsOf(q: { options: RetoursOption[] }): RetoursOption[] {
  return q.options.length > 0 ? q.options : DEFAULT_OPTIONS;
}

export const RetoursAnswers = z
  .object({
    title: z.string().optional(),
    savedAt: z.string(),
    answers: z.array(
      z.object({ id, choice: z.array(z.string()), note: z.string().optional() }).strict(),
    ),
  })
  .strict();
export type RetoursAnswers = z.infer<typeof RetoursAnswers>;

/** Réponses qui ne correspondent à aucune question ou option : le document a changé entre-temps. */
export function unknownAnswers(doc: RetoursQuestions, a: RetoursAnswers): string[] {
  return a.answers.flatMap((r) => {
    const q = doc.items.find((x) => x.id === r.id);
    if (!q) return [`question inconnue : ${r.id}`];
    const ids = optionsOf(q).map((o) => o.id);
    return r.choice
      .filter((c) => !ids.includes(c))
      .map((c) => `${r.id} : option inconnue « ${c} »`);
  });
}

/** Résumé à lire avant d'appliquer : ce qui change d'abord, puis ce qui reste, puis l'absence de réponse. */
export function summaryLines(doc: RetoursQuestions, a: RetoursAnswers): string[] {
  const change: string[] = [];
  const keep: string[] = [];
  const none: string[] = [];
  for (const q of doc.items) {
    const r = a.answers.find((x) => x.id === q.id);
    if (!r || (r.choice.length === 0 && !r.note)) {
      none.push(`- ${q.id} : ${q.question}`);
      continue;
    }
    const names = r.choice.map((c) => optionsOf(q).find((o) => o.id === c)?.label ?? c);
    const line = [
      `- ${q.id} : ${q.question}`,
      `  → ${names.join(", ") || "pas de choix"}${r.note ? ` · « ${r.note} »` : ""}`,
      ...(q.context.length > 0 ? [`  où : ${q.context.join(" ; ")}`] : []),
    ];
    const settled = q.current ?? (q.options.length === 0 ? "ok" : undefined);
    const same = !r.note && r.choice.length === 1 && r.choice[0] === settled;
    (same ? keep : change).push(...line);
  }
  const block = (title: string, lines: string[]) =>
    lines.length > 0 ? ["", `## ${title}`, "", ...lines] : [];
  return [
    `# ${doc.title}`,
    ...block("À appliquer", change),
    ...block("Rien à changer", keep),
    ...block("Sans réponse", none),
  ];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** JSON dans une balise `<script>` : aucun `<` brut, pour ne jamais fermer la balise. */
const inline = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

/** Page autonome. `images` : adresse de chaque image (data URI), déjà lue. */
export function retoursHtml(
  doc: RetoursQuestions,
  images: ReadonlyMap<string, string>,
  key: string,
): string {
  let group: string | undefined;
  const cards = doc.items.map((q) => {
    const head = q.group && q.group !== group ? `<h2 class="group">${esc(q.group)}</h2>` : "";
    group = q.group ?? group;
    const figures = q.images
      .map((i) => {
        const label = i.label ? `<figcaption>${esc(i.label)}</figcaption>` : "";
        return `<figure><a href="${esc(images.get(i.src) ?? "")}" target="_blank"><img alt="${esc(i.label ?? "")}" src="${esc(images.get(i.src) ?? "")}"></a>${label}</figure>`;
      })
      .join("");
    const buttons = optionsOf(q)
      .map((o) => {
        const now = o.id === q.current ? `<em>en place</em>` : "";
        const detail = o.detail ? `<small>${esc(o.detail)}</small>` : "";
        return `<button type="button" aria-pressed="false" data-option="${esc(o.id)}"><span>${esc(o.label)} ${now}</span>${detail}</button>`;
      })
      .join("");
    return `${head}<article data-id="${esc(q.id)}" data-multiple="${q.multiple}">
<h3>${esc(q.question)}</h3>${q.why ? `<p class="why">${esc(q.why)}</p>` : ""}
${figures ? `<div class="images">${figures}</div>` : ""}
<div class="options" role="group" aria-label="${esc(q.question)}">${buttons}</div>
<textarea rows="1" placeholder="Une correction, un mot (facultatif)" aria-label="Note : ${esc(q.question)}"></textarea>
</article>`;
  });
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(doc.title)}</title><style>${CSS}</style></head><body>
<header><h1>${esc(doc.title)}</h1><span id="count" role="status"></span>
<button type="button" id="todo" aria-pressed="false">Sans réponse</button>
<button type="button" id="copy">Copier</button><button type="button" id="save">Enregistrer</button></header>
<main>${doc.intro ? `<p class="intro">${esc(doc.intro)}</p>` : ""}
${cards.join("\n")}</main>
<script>const KEY=${inline(key)},TITLE=${inline(doc.title)};${SCRIPT}</script></body></html>
`;
}

const CSS = `
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#120f0b;color:#f4f0ea;font:17px/1.45 "Atkinson Hyperlegible Next",system-ui,sans-serif}
header{position:sticky;top:0;z-index:2;background:#120f0b;border-bottom:1px solid #4a443d;padding:10px 20px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
h1{font-size:20px;margin:0 auto 0 0}main{max-width:900px;margin:0 auto;padding:20px;display:grid;gap:16px}
.group{font-size:22px;margin:20px 0 0}h3{font-size:19px;margin:0}.intro,.why,figcaption,small,#count{color:#c3bab0}
.intro,.why{margin:0}article{display:grid;gap:12px;border:1px solid #4a443d;border-radius:16px;padding:16px}
article.done{border-color:#f4f0ea}.images{display:flex;gap:12px;overflow-x:auto}
figure{margin:0;flex:0 0 auto}img{display:block;max-height:420px;max-width:min(100%,640px);border-radius:12px;background:#eeebe5}
figcaption{font-size:14px;margin-top:4px}.options{display:flex;flex-wrap:wrap;gap:10px}
button{min-height:48px;padding:8px 16px;border-radius:12px;border:1px solid #857d75;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;text-align:left}
button small{display:block;font-weight:400}em{font-style:normal;font-weight:400;font-size:14px;opacity:.75}em::before{content:"· "}
button[aria-pressed=true]{background:#f4f0ea;color:#191511}button[aria-pressed=true] small{color:#4a443d}
#save{background:#f0a262;border-color:#f0a262;color:#191511}
button:focus-visible,textarea:focus-visible{outline:3px solid #f0a262;outline-offset:2px}
textarea{width:100%;min-height:48px;border-radius:12px;border:1px solid #857d75;background:#1d1915;color:inherit;font:inherit;padding:10px;field-sizing:content}
body.todo article.done,body.todo .group{display:none}
`;

const SCRIPT = `
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const served=location.protocol.startsWith("http"),cards=$$("article");
let timer;
const read=()=>({title:TITLE,savedAt:new Date().toISOString(),answers:cards.map(c=>{
  const note=$("textarea",c).value.trim();
  return{id:c.dataset.id,choice:$$("[aria-pressed=true]",c).map(b=>b.dataset.option),...(note?{note}:{})}
}).filter(a=>a.choice.length||a.note)});
const status=t=>{$("#count").textContent=t};
const count=()=>{let n=0;for(const c of cards){const d=!!$("[aria-pressed=true]",c)||!!$("textarea",c).value.trim();c.classList.toggle("done",d);n+=d}return n+" / "+cards.length};
const fill=d=>{for(const a of d?.answers??[]){const c=cards.find(x=>x.dataset.id===a.id);if(!c)continue;
  for(const b of $$(".options button",c))b.setAttribute("aria-pressed",a.choice.includes(b.dataset.option));
  $("textarea",c).value=a.note??""}};
async function send(){
  try{const r=await fetch("reponses.json",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(read())});
    if(!r.ok)throw new Error();status(count()+" · enregistré");return true}
  catch{status(count()+" · pas enregistré : utiliser « Copier »");return false}}
function changed(){status(count());try{localStorage.setItem(KEY,JSON.stringify(read()))}catch{}
  if(served){clearTimeout(timer);timer=setTimeout(send,600)}}
document.addEventListener("click",e=>{const b=e.target.closest(".options button");if(!b)return;
  const c=b.closest("article"),on=b.getAttribute("aria-pressed")==="true";
  if(c.dataset.multiple!=="true")for(const x of $$(".options button",c))x.setAttribute("aria-pressed","false");
  b.setAttribute("aria-pressed",String(!on));changed()});
document.addEventListener("input",changed);
$("#todo").onclick=e=>{const on=document.body.classList.toggle("todo");e.currentTarget.setAttribute("aria-pressed",on)};
$("#copy").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(read(),null,2));status(count()+" · copié")}catch{status("copie refusée : utiliser « Enregistrer »")}};
$("#save").onclick=()=>{if(served)return void send();
  const a=document.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify(read(),null,2)+"\\n"],{type:"application/json"}));
  a.href=u;a.download="reponses-"+KEY.split("/").pop()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status(count()+" · fichier téléchargé")};
(async()=>{let d=null;if(served){try{const r=await fetch("reponses.json");if(r.ok)d=await r.json()}catch{}}
  if(!d){try{d=JSON.parse(localStorage.getItem(KEY))}catch{}}fill(d);status(count())})();
`;
