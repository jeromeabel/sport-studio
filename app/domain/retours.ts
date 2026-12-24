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

/** Règle de design qui contraint l'écran : montrée avec la question, chacune reçoit un cran. */
const Rule = z
  .object({
    id,
    text: z.string().min(1),
    /** Ce qui la justifie : vote, principe, contrainte. */
    why: z.string().optional(),
    /** D'où elle vient : lot, fichier, date du vote. */
    source: z.string().optional(),
    /** Effets domino : écrans, composants, gardes touchés si elle change. */
    affects: z.array(z.string()).default([]),
  })
  .strict();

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
    /** Sans options : échelle Garder / Retoucher / Repenser / Explorer au lieu de « Ça me va ». */
    scale: z.boolean().default(false),
    rules: z.array(Rule).default([]),
  })
  .strict();

type RetoursOption = z.infer<typeof Option>;

export const DEFAULT_OPTIONS: RetoursOption[] = [
  { id: "ok", label: "Ça me va" },
  { id: "corriger", label: "À corriger" },
];

/** Avis non binaire : de « rien à faire » à « montre-moi d'autres voies ». */
export const SCALE_OPTIONS: RetoursOption[] = [
  { id: "garder", label: "Garder", detail: "Ça marche" },
  { id: "retoucher", label: "Retoucher", detail: "Bonne idée, détails à corriger" },
  { id: "repenser", label: "Repenser", detail: "Le principe ne marche pas" },
  { id: "explorer", label: "Explorer", detail: "Pas sûr : montre-moi d'autres voies" },
];

/** Cran d'une règle. `garder` (ou pas de réponse) : rien à faire. */
export const RULE_STANCES = [
  { id: "garder", label: "Garder" },
  { id: "preciser", label: "À préciser" },
  { id: "remettre", label: "Remettre en cause" },
  { id: "explorer", label: "Explorer" },
] as const;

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

export function optionsOf(q: { options: RetoursOption[]; scale?: boolean }): RetoursOption[] {
  if (q.options.length > 0) return q.options;
  return q.scale ? SCALE_OPTIONS : DEFAULT_OPTIONS;
}

/** Option qui veut dire « rien à faire » quand elle est choisie seule. */
function settledOf(q: RetoursQuestion): string | undefined {
  if (q.current) return q.current;
  if (q.options.length > 0) return undefined;
  return q.scale ? "garder" : "ok";
}

const pct = z.number().min(0).max(100);
/** Zone tracée sur une image de la question, en pourcentages de l'image. */
const Mark = z
  .object({
    img: z.number().int().min(0),
    x: pct,
    y: pct,
    w: pct,
    h: pct,
    note: z.string().default(""),
  })
  .strict();
const Attachment = z
  .string()
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, "image jointe illisible");

export const RetoursAnswers = z
  .object({
    title: z.string().optional(),
    savedAt: z.string(),
    answers: z.array(
      z
        .object({
          id,
          choice: z.array(z.string()),
          note: z.string().optional(),
          marks: z.array(Mark).optional(),
          rules: z
            .array(z.object({ id, stance: z.string(), note: z.string().optional() }).strict())
            .optional(),
          attachments: z.array(Attachment).optional(),
        })
        .strict(),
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
    const stances: string[] = RULE_STANCES.map((s) => s.id);
    return [
      ...r.choice.filter((c) => !ids.includes(c)).map((c) => `${r.id} : option inconnue « ${c} »`),
      ...(r.marks ?? [])
        .filter((m) => m.img >= q.images.length)
        .map((m) => `${r.id} : zone sur une image inconnue (${m.img + 1})`),
      ...(r.rules ?? []).flatMap((x) =>
        !q.rules.some((y) => y.id === x.id)
          ? [`${r.id} : règle inconnue « ${x.id} »`]
          : stances.includes(x.stance)
            ? []
            : [`${r.id} : cran inconnu « ${x.stance} »`],
      ),
    ];
  });
}

/** Images jointes d'une réponse → fichiers à écrire sous `jointes/`. */
export function attachmentFiles(a: RetoursAnswers): { name: string; base64: string }[] {
  return a.answers.flatMap((r) =>
    (r.attachments ?? []).map((uri, i) => {
      const [, ext, base64] = /^data:image\/(\w+);base64,(.*)$/.exec(uri)!;
      return { name: `jointes/${r.id}-${i + 1}.${ext === "jpeg" ? "jpg" : ext}`, base64: base64! };
    }),
  );
}

const round = (n: number) => Math.round(n);

/** Lignes de détail d'une réponse : zones, règles, images jointes. */
function detailLines(q: RetoursQuestion, r: RetoursAnswers["answers"][number]): string[] {
  const marks = (r.marks ?? []).map((m, i) => {
    const img = q.images[m.img]?.label ?? `image ${m.img + 1}`;
    const where = `x ${round(m.x)}–${round(m.x + m.w)} %, y ${round(m.y)}–${round(m.y + m.h)} %`;
    return `  zone ${i + 1} (${img}, ${where}) : ${m.note || "sans note"}`;
  });
  const rules = (r.rules ?? [])
    .filter((x) => x.stance !== "garder" || x.note)
    .map((x) => {
      const rule = q.rules.find((y) => y.id === x.id);
      const stance = RULE_STANCES.find((s) => s.id === x.stance)?.label ?? x.stance;
      const affects = rule?.affects.length ? ` (touche : ${rule.affects.join(", ")})` : "";
      return `  règle ${x.id} → ${stance}${x.note ? ` · « ${x.note} »` : ""}${affects}`;
    });
  const files = (r.attachments ?? []).map((_, i) => `  image jointe : jointes/${r.id}-${i + 1}.*`);
  return [...marks, ...rules, ...files];
}

/** Résumé à lire avant d'appliquer : ce qui change d'abord, puis ce qui reste, puis l'absence de réponse. */
export function summaryLines(doc: RetoursQuestions, a: RetoursAnswers): string[] {
  const change: string[] = [];
  const keep: string[] = [];
  const none: string[] = [];
  for (const q of doc.items) {
    const r = a.answers.find((x) => x.id === q.id);
    const extra = r ? detailLines(q, r) : [];
    if (!r || (r.choice.length === 0 && !r.note && extra.length === 0)) {
      none.push(`- ${q.id} : ${q.question}`);
      continue;
    }
    const names = r.choice.map((c) => optionsOf(q).find((o) => o.id === c)?.label ?? c);
    const line = [
      `- ${q.id} : ${q.question}`,
      `  → ${names.join(", ") || "pas de choix"}${r.note ? ` · « ${r.note} »` : ""}`,
      ...extra,
      ...(q.context.length > 0 ? [`  où : ${q.context.join(" ; ")}`] : []),
    ];
    const settled = settledOf(q);
    const same =
      !r.note &&
      extra.length === 0 &&
      (r.choice.length === 0 || (r.choice.length === 1 && r.choice[0] === settled));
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
      .map((i, n) => {
        const src = esc(images.get(i.src) ?? "");
        const open = `<button type="button" class="open">agrandir</button>`;
        return `<figure><div class="shot" data-img="${n}"><img alt="${esc(i.label ?? "")}" src="${src}" draggable="false"></div><figcaption>${i.label ? `${esc(i.label)} · ` : ""}${open}</figcaption></figure>`;
      })
      .join("");
    const buttons = optionsOf(q)
      .map((o) => {
        const now = o.id === q.current ? `<em>en place</em>` : "";
        const detail = o.detail ? `<small>${esc(o.detail)}</small>` : "";
        return `<button type="button" aria-pressed="false" data-option="${esc(o.id)}"><span>${esc(o.label)} ${now}</span>${detail}</button>`;
      })
      .join("");
    const rules = q.rules
      .map((r) => {
        const meta = [
          r.why,
          r.source && `Source : ${r.source}`,
          r.affects.length > 0 && `Touche : ${r.affects.join(", ")}`,
        ]
          .filter(Boolean)
          .map((t) => `<small>${esc(t as string)}</small>`)
          .join("");
        const stances = RULE_STANCES.map(
          (x) =>
            `<button type="button" aria-pressed="false" data-stance="${x.id}">${esc(x.label)}</button>`,
        ).join("");
        return `<li data-rule="${esc(r.id)}"><p>${esc(r.text)}</p>${meta}<div class="stances" role="group" aria-label="${esc(r.text)}">${stances}</div><input type="text" placeholder="Pourquoi, ou quelle autre voie (facultatif)" aria-label="Note sur la règle : ${esc(r.text)}"></li>`;
      })
      .join("");
    return `${head}<article data-id="${esc(q.id)}" data-multiple="${q.multiple}">
<h3>${esc(q.question)}</h3>${q.why ? `<p class="why">${esc(q.why)}</p>` : ""}
${figures ? `<div class="images">${figures}</div><p class="hint">Tracer un rectangle sur une image pour montrer une zone.</p><ol class="marks"></ol>` : ""}
${rules ? `<details class="rules"><summary>Règles de cet écran (${q.rules.length})</summary><ul>${rules}</ul></details>` : ""}
<div class="options" role="group" aria-label="${esc(q.question)}">${buttons}</div>
<textarea rows="1" placeholder="Une correction, un mot ; coller une image (Ctrl+V) ou la déposer ici" aria-label="Note : ${esc(q.question)}"></textarea>
<div class="attachments"></div>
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
figure{margin:0;flex:0 0 auto;max-width:min(100%,640px)}img{display:block;max-height:420px;max-width:min(100%,640px);border-radius:12px;background:#eeebe5}
figcaption{font-size:14px;margin-top:4px}.options{display:flex;flex-wrap:wrap;gap:10px}
button{min-height:48px;padding:8px 16px;border-radius:12px;border:1px solid #857d75;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;text-align:left}
button small{display:block;font-weight:400}em{font-style:normal;font-weight:400;font-size:14px;opacity:.75}em::before{content:"· "}
button[aria-pressed=true]{background:#f4f0ea;color:#191511}button[aria-pressed=true] small{color:#4a443d}
#save{background:#f0a262;border-color:#f0a262;color:#191511}
button:focus-visible,textarea:focus-visible{outline:3px solid #f0a262;outline-offset:2px}
textarea{width:100%;min-height:48px;border-radius:12px;border:1px solid #857d75;background:#1d1915;color:inherit;font:inherit;padding:10px;field-sizing:content}
body.todo article.done,body.todo .group{display:none}
.shot{position:relative;cursor:crosshair;user-select:none;touch-action:none}
.shot img{max-height:560px}
.open{border:0;background:none;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer}
.mark{position:absolute;border:3px solid #f0a262;border-radius:4px;background:#f0a26222;pointer-events:none}
.mark span{position:absolute;top:-3px;left:-3px;background:#f0a262;color:#191511;font:700 13px/1 system-ui;padding:3px 6px;border-radius:4px 0 4px 0}
.hint{margin:0;font-size:14px;color:#c3bab0}
.marks{margin:0;padding-left:24px;display:grid;gap:8px}.marks li{display:flex;gap:8px;align-items:center}
.marks input,.rules input{flex:1;min-height:40px;border-radius:10px;border:1px solid #857d75;background:#1d1915;color:inherit;font:inherit;padding:6px 10px}
.marks button,.attachments button{min-height:40px;padding:4px 12px}
.rules summary{cursor:pointer;font-weight:600}.rules ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:12px}
.rules li{display:grid;gap:6px;border-left:3px solid #4a443d;padding-left:12px}.rules li p{margin:0}
.rules small{color:#c3bab0}.rules input{width:100%}
.stances{display:flex;flex-wrap:wrap;gap:6px}.stances button{min-height:40px;padding:4px 12px;font-size:15px}
.attachments{display:flex;flex-wrap:wrap;gap:8px}.attachments:empty{display:none}
.attachments figure{display:grid;gap:4px}.attachments img{max-height:160px}
article.drop{outline:3px dashed #f0a262}
`;

const SCRIPT = `
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const served=location.protocol.startsWith("http"),cards=$$("article");
const state=new Map(cards.map(c=>[c.dataset.id,{marks:[],att:[]}]));
let timer;
const r1=n=>Math.round(n*10)/10;
const read=()=>({title:TITLE,savedAt:new Date().toISOString(),answers:cards.map(c=>{
  const note=$("textarea",c).value.trim(),st=state.get(c.dataset.id);
  const rules=$$("[data-rule]",c).map(li=>{const b=$("[aria-pressed=true]",li),n=$("input",li).value.trim();
    return b||n?{id:li.dataset.rule,stance:b?b.dataset.stance:"garder",...(n?{note:n}:{})}:null}).filter(Boolean);
  const marks=st.marks.map(m=>({img:m.img,x:r1(m.x),y:r1(m.y),w:r1(m.w),h:r1(m.h),note:m.note}));
  return{id:c.dataset.id,choice:$$(".options [aria-pressed=true]",c).map(b=>b.dataset.option),...(note?{note}:{}),
    ...(marks.length?{marks}:{}),...(rules.length?{rules}:{}),...(st.att.length?{attachments:st.att}:{})}
}).filter(a=>a.choice.length||a.note||a.marks||a.rules||a.attachments)});
const status=t=>{$("#count").textContent=t};
const answered=c=>{const st=state.get(c.dataset.id);return !!$(".options [aria-pressed=true]",c)||!!$("textarea",c).value.trim()||st.marks.length>0||st.att.length>0||!!$(".stances [aria-pressed=true]",c)};
const count=()=>{let n=0;for(const c of cards){const d=answered(c);c.classList.toggle("done",d);n+=d}return n+" / "+cards.length};
function draw(c){const st=state.get(c.dataset.id);
  for(const s of $$(".shot",c)){for(const m of $$(".mark",s))m.remove();
    st.marks.forEach((m,i)=>{if(m.img!==+s.dataset.img)return;const d=document.createElement("div");d.className="mark";
      d.style.cssText="left:"+m.x+"%;top:"+m.y+"%;width:"+m.w+"%;height:"+m.h+"%";
      const n=document.createElement("span");n.textContent=i+1;d.append(n);s.append(d)})}
  const ol=$(".marks",c);if(ol){ol.replaceChildren(...st.marks.map((m,i)=>{const li=document.createElement("li");
    const t=document.createElement("input");t.type="text";t.value=m.note;t.placeholder="Zone "+(i+1)+" : ce qui ne va pas";
    t.setAttribute("aria-label","Note de la zone "+(i+1));t.oninput=()=>{m.note=t.value;changed()};
    const x=document.createElement("button");x.type="button";x.textContent="Retirer";x.onclick=()=>{st.marks.splice(i,1);draw(c);changed()};
    li.append(t,x);return li}))}
  $(".attachments",c).replaceChildren(...st.att.map((u,i)=>{const f=document.createElement("figure");f.style.margin="0";
    const im=document.createElement("img");im.src=u;im.alt="Image jointe "+(i+1);
    const x=document.createElement("button");x.type="button";x.textContent="Retirer";x.onclick=()=>{st.att.splice(i,1);draw(c);changed()};
    f.append(im,x);return f}))}
const fill=d=>{for(const a of d?.answers??[]){const c=cards.find(x=>x.dataset.id===a.id);if(!c)continue;
  for(const b of $$(".options button",c))b.setAttribute("aria-pressed",a.choice.includes(b.dataset.option));
  $("textarea",c).value=a.note??"";const st=state.get(a.id);st.marks=(a.marks??[]).map(m=>({...m}));st.att=[...(a.attachments??[])];
  for(const r of a.rules??[]){const li=$$("[data-rule]",c).find(x=>x.dataset.rule===r.id);if(!li)continue;
    for(const b of $$("button",li))b.setAttribute("aria-pressed",b.dataset.stance===r.stance);$("input",li).value=r.note??""}
  draw(c)}};
async function send(){
  try{const r=await fetch("reponses.json",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(read())});
    if(!r.ok)throw new Error();status(count()+" · enregistré");return true}
  catch{status(count()+" · pas enregistré : utiliser « Copier »");return false}}
function changed(){status(count());try{localStorage.setItem(KEY,JSON.stringify(read()))}catch{}
  if(served){clearTimeout(timer);timer=setTimeout(send,600)}}
document.addEventListener("click",e=>{const b=e.target.closest(".options button, .stances button");if(!b)return;
  const g=b.parentElement,on=b.getAttribute("aria-pressed")==="true";
  if(g.classList.contains("stances")||b.closest("article").dataset.multiple!=="true")for(const x of $$("button",g))x.setAttribute("aria-pressed","false");
  b.setAttribute("aria-pressed",String(!on));changed()});
document.addEventListener("input",e=>{if(e.target.closest(".marks"))return;changed()});
// Un navigateur refuse d'ouvrir une adresse « data: » dans un onglet : passer par un blob.
document.addEventListener("click",async e=>{const b=e.target.closest(".open");if(!b)return;
  const t=open("","_blank"),bl=await(await fetch($("img",b.closest("figure")).src)).blob();
  if(t)t.location.href=URL.createObjectURL(bl)});
let drag=null;
document.addEventListener("pointerdown",e=>{const s=e.target.closest(".shot");if(!s||e.button!==0)return;e.preventDefault();
  const box=$("img",s).getBoundingClientRect(),p=ev=>({x:Math.min(100,Math.max(0,(ev.clientX-box.left)/box.width*100)),y:Math.min(100,Math.max(0,(ev.clientY-box.top)/box.height*100))});
  const o=p(e),el=document.createElement("div");el.className="mark";s.append(el);s.setPointerCapture(e.pointerId);
  drag={s,o,p,el,r:{x:o.x,y:o.y,w:0,h:0}}});
document.addEventListener("pointermove",e=>{if(!drag)return;const q=drag.p(e),o=drag.o;
  drag.r={x:Math.min(o.x,q.x),y:Math.min(o.y,q.y),w:Math.abs(q.x-o.x),h:Math.abs(q.y-o.y)};
  drag.el.style.cssText="left:"+drag.r.x+"%;top:"+drag.r.y+"%;width:"+drag.r.w+"%;height:"+drag.r.h+"%"});
document.addEventListener("pointerup",()=>{if(!drag)return;const {s,r,el}=drag;drag=null;el.remove();
  if(r.w<2||r.h<1)return;const c=s.closest("article"),st=state.get(c.dataset.id);
  st.marks.push({img:+s.dataset.img,...r,note:""});draw(c);changed();const ins=$$(".marks input",c);ins[ins.length-1]?.focus()});
function attach(c,files){const st=state.get(c.dataset.id);
  for(const f of files){if(!/^image\\/(png|jpeg|webp)$/.test(f.type))continue;const rd=new FileReader();
    rd.onload=()=>{st.att.push(rd.result);draw(c);changed()};rd.readAsDataURL(f)}}
document.addEventListener("paste",e=>{const c=e.target.closest?.("article");if(!c)return;
  const files=[...(e.clipboardData?.files??[])];if(files.length){e.preventDefault();attach(c,files)}});
document.addEventListener("dragover",e=>{const c=e.target.closest?.("article");if(!c)return;e.preventDefault();c.classList.add("drop")});
document.addEventListener("dragleave",e=>{e.target.closest?.("article")?.classList.remove("drop")});
document.addEventListener("drop",e=>{const c=e.target.closest?.("article");if(!c)return;e.preventDefault();c.classList.remove("drop");attach(c,[...e.dataTransfer.files])});
$("#todo").onclick=e=>{const on=document.body.classList.toggle("todo");e.currentTarget.setAttribute("aria-pressed",on)};
$("#copy").onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(read(),null,2));status(count()+" · copié")}catch{status("copie refusée : utiliser « Enregistrer »")}};
$("#save").onclick=()=>{if(served)return void send();
  const a=document.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify(read(),null,2)+"\\n"],{type:"application/json"}));
  a.href=u;a.download="reponses-"+KEY.split("/").pop()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);status(count()+" · fichier téléchargé")};
(async()=>{let d=null;if(served){try{const r=await fetch("reponses.json");if(r.ok)d=await r.json()}catch{}}
  if(!d){try{d=JSON.parse(localStorage.getItem(KEY))}catch{}}fill(d);status(count())})();
`;
