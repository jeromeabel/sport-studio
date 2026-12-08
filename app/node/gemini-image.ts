import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { PromptPart } from "../domain/posture-gen.ts";

const API = "https://generativelanguage.googleapis.com/v1beta";

/** `GOOGLE_API_KEY` de l'environnement, sinon de `.env.local` à la racine. Jamais affichée. */
export function apiKey(root: string): string {
  if (process.env.GOOGLE_API_KEY) return process.env.GOOGLE_API_KEY;
  const file = join(root, ".env.local");
  if (existsSync(file)) {
    const m = /^GOOGLE_API_KEY=(.*)$/m.exec(readFileSync(file, "utf8"));
    const v = m?.[1]?.trim().replace(/^["']|["']$/g, "");
    if (v) return v;
  }
  throw new Error("GOOGLE_API_KEY absente (environnement ou .env.local)");
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

const inline = (bytes: Uint8Array): Part => ({
  inlineData: { mimeType: "image/png", data: Buffer.from(bytes).toString("base64") },
});

/** Requête `generateContent` : sortie image seule, carrée. */
export function buildRequest(parts: PromptPart[], style: Uint8Array, model: Uint8Array | null) {
  return {
    contents: [
      {
        role: "user",
        parts: parts.map((p): Part => {
          if (p.kind === "text") return { text: p.text };
          if (p.kind === "style") return inline(style);
          if (!model) throw new Error("image modèle attendue");
          return inline(model);
        }),
      },
    ],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
  };
}

async function call(key: string, method: "GET" | "POST", path: string, body?: unknown) {
  const res = await fetch(`${API}/${path}`, {
    method,
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const err = json.error as { code?: number; message?: string } | undefined;
    throw new Error(`API ${res.status} : ${(err?.message ?? JSON.stringify(json)).slice(0, 300)}`);
  }
  return json;
}

export type ImageOut = { bytes: Uint8Array; mime: string } | { error: string };

/** Image d'une réponse `generateContent`, ou la raison de son absence. */
export function imageOf(response: unknown): ImageOut {
  const r = response as {
    candidates?: {
      content?: { parts?: { inlineData?: { mimeType: string; data: string } }[] };
      finishReason?: string;
    }[];
    promptFeedback?: { blockReason?: string };
  };
  const part = r?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
  if (part?.inlineData)
    return { bytes: Buffer.from(part.inlineData.data, "base64"), mime: part.inlineData.mimeType };
  return {
    error: `pas d'image (${r?.promptFeedback?.blockReason ?? r?.candidates?.[0]?.finishReason ?? "réponse vide"})`,
  };
}

/** Un appel direct, plein tarif. */
export async function generate(key: string, modelId: string, request: unknown): Promise<ImageOut> {
  return imageOf(await call(key, "POST", `models/${modelId}:generateContent`, request));
}

/** Crée un lot (requêtes en ligne, moitié prix, rendu en 24 h au plus) ; renvoie son nom `batches/…`. */
export async function createBatch(
  key: string,
  modelId: string,
  name: string,
  requests: { key: string; request: unknown }[],
): Promise<string> {
  const op = await call(key, "POST", `models/${modelId}:batchGenerateContent`, {
    batch: {
      display_name: name,
      input_config: {
        requests: {
          requests: requests.map((r) => ({ request: r.request, metadata: { key: r.key } })),
        },
      },
    },
  });
  const id =
    (op.name as string | undefined) ?? (op.metadata as { name?: string } | undefined)?.name;
  if (!id) throw new Error(`lot créé sans nom : ${JSON.stringify(op).slice(0, 300)}`);
  return id;
}

export type BatchState = { state: string; results: Map<string, ImageOut> | null };

/** État d'un lot ; résultats par clé une fois terminé (repli sur l'ordre si la clé manque). */
export async function getBatch(key: string, name: string, keys: string[]): Promise<BatchState> {
  const op = await call(key, "GET", name);
  const meta = (op.metadata ?? {}) as { state?: string; output?: unknown };
  const state =
    meta.state ?? (op.state as string | undefined) ?? (op.done ? "BATCH_STATE_SUCCEEDED" : "?");
  type Inlined = { inlinedResponses?: { inlinedResponses?: unknown[] } };
  const list =
    (op.response as Inlined | undefined)?.inlinedResponses?.inlinedResponses ??
    (meta.output as Inlined | undefined)?.inlinedResponses?.inlinedResponses ??
    null;
  if (!list) return { state, results: null };
  const results = new Map<string, ImageOut>();
  list.forEach((raw, i) => {
    const item = raw as {
      response?: unknown;
      error?: { message?: string };
      metadata?: { key?: string };
    };
    const k = item.metadata?.key ?? keys[i];
    if (!k) return;
    results.set(k, item.error ? { error: item.error.message ?? "erreur" } : imageOf(item.response));
  });
  return { state, results };
}
