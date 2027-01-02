import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_MODEL_ATTEMPTS = 4;

const FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash",
  "gemini-3.0-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
] as const;

const EXCLUDED_MODEL_PATTERNS = [
  "embedding",
  "imagen",
  "veo",
  "lyria",
  "tts",
  "transcribe",
  "audio",
  "live",
  "image",
  "banana",
  "genie",
  "robotics",
  "computer-use",
  "deep-research",
  "aqa",
  "learnlm",
  "bisociative",
  "decision",
];

type HistoryTurn = { role: "user" | "model"; text: string };
type QuotaResult = {
  allowed?: boolean;
  chat_used: number;
  chat_limit: number;
  program_used: number;
  program_limit: number;
};

type RawModelEntry = {
  name?: string;
  supportedGenerationMethods?: string[];
};

type ModelCache = {
  ids: string[];
  expiresAt: number;
};

let cachedModels: ModelCache | null = null;
const thinkingUnsupported = new Set<string>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function isTextChatModel(entry: RawModelEntry): boolean {
  const id = (entry.name ?? "").replace(/^models\//, "").toLowerCase();
  if (!id || !id.includes("gemini")) return false;
  if (!Array.isArray(entry.supportedGenerationMethods)) return false;
  if (!entry.supportedGenerationMethods.includes("generateContent")) return false;
  return !EXCLUDED_MODEL_PATTERNS.some((pattern) => id.includes(pattern));
}

function scoreModelPriority(id: string): number {
  const lower = id.toLowerCase();
  let score = 0;

  if (lower.includes("flash-lite") && !lower.includes("exp") && !lower.includes("thinking")) {
    score += 210;
  } else if (
    lower.includes("flash") &&
    !lower.includes("lite") &&
    !lower.includes("exp") &&
    !lower.includes("thinking")
  ) {
    score += 190;
  } else if (lower.includes("flash")) {
    score += 120;
  } else if (lower.includes("pro")) {
    score += 60;
  }

  const versionMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
  if (versionMatch) {
    score += Math.round(parseFloat(versionMatch[1]) * 10);
  }

  if (lower.includes("thinking")) score -= 80;
  if (/\d{2}-\d{4}|\d{4}-\d{2}|-\d{3}$/.test(lower)) score -= 25;
  if (lower.includes("preview")) score -= 15;
  if (lower.includes("exp")) score -= 40;

  return score;
}

async function discoverActiveModels(geminiApiKey: string): Promise<string[]> {
  const now = Date.now();
  if (cachedModels && cachedModels.expiresAt > now && cachedModels.ids.length > 0) {
    return cachedModels.ids;
  }

  try {
    const response = await fetch(`${API_BASE}/models?pageSize=100`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "x-goog-api-key": geminiApiKey,
      },
    });
    if (!response.ok) {
      return [...FALLBACK_MODELS];
    }

    const data = (await response.json().catch(() => ({}))) as { models?: RawModelEntry[] };
    const rawModels = Array.isArray(data.models) ? data.models : [];
    const ids = Array.from(
      new Set(
        rawModels
          .filter(isTextChatModel)
          .map((entry) => (entry.name ?? "").replace(/^models\//, "").trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => scoreModelPriority(b) - scoreModelPriority(a));

    if (ids.length === 0) {
      return [...FALLBACK_MODELS];
    }

    cachedModels = { ids, expiresAt: now + MODEL_CACHE_TTL_MS };
    return ids;
  } catch {
    return [...FALLBACK_MODELS];
  }
}

function buildThinkingConfig(modelId: string): Record<string, unknown> | undefined {
  if (thinkingUnsupported.has(modelId)) return undefined;
  const lower = modelId.toLowerCase();
  if (lower.includes("gemini-2.5-pro")) {
    return { thinkingBudget: 128 };
  }
  if (lower.includes("gemini-2.5")) {
    return { thinkingBudget: 0 };
  }
  if (
    lower.includes("gemini-3") ||
    lower.includes("gemini-4") ||
    lower.includes("helium") ||
    lower.includes("hydrogen")
  ) {
    return { thinkingLevel: "MINIMAL" };
  }
  return undefined;
}

function isThinkingConfigError(status: number, message: string): boolean {
  return status === 400 && /thinking|unknown name|thinkingbudget|thinkinglevel/i.test(message);
}

function extractText(result: {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}): string {
  const parts = result.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Yalnızca POST desteklenir." }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: "Oturum doğrulaması gerekli." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: authError } = await supabase.auth.getUser();
  if (authError || !userData?.user) {
    return jsonResponse({ error: "Geçersiz veya süresi dolmuş oturum." }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Geçersiz JSON gövdesi." }, 400);
  }

  if (body.action === "quota") {
    const { data: quota, error: quotaErr } = await supabase.rpc("get_ai_quota");
    if (quotaErr) {
      return jsonResponse({ error: "Kota bilgisi alınamadı." }, 500);
    }
    return jsonResponse({ quota });
  }

  const mode = body.mode === "program" ? "program" : body.mode === "chat" ? "chat" : null;
  if (!mode) {
    return jsonResponse({ error: "Geçersiz istek modu." }, 400);
  }

  const input = typeof body.input === "string" ? body.input.trim() : "";
  if (!input || input.length > 12000) {
    return jsonResponse({ error: "Mesaj 1 ile 12.000 karakter arasında olmalıdır." }, 400);
  }

  const geminiApiKey = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
  if (!geminiApiKey) {
    return jsonResponse(
      { error: "Sunucu tarafı GEMINI_API_KEY henüz yapılandırılmadı. Kendi anahtarını Ayarlar ekranından bağlayabilirsin." },
      503,
    );
  }

  // Gemini çağrısından önce kotayı yalnızca kontrol et; hak sadece başarılı yanıtta düşülür.
  const { data: currentQuotaData, error: quotaCheckErr } = await supabase.rpc("get_ai_quota");
  if (quotaCheckErr || !currentQuotaData) {
    return jsonResponse({ error: "Kota kontrolü başarısız oldu." }, 500);
  }
  const currentQuota = currentQuotaData as QuotaResult;
  const limitReached =
    mode === "program"
      ? currentQuota.program_used >= currentQuota.program_limit
      : currentQuota.chat_used >= currentQuota.chat_limit;
  if (limitReached) {
    return jsonResponse(
      {
        error:
          mode === "program"
            ? `Günlük program oluşturma limitine ulaştın (${currentQuota.program_limit}/${currentQuota.program_limit}). Yarın tekrar dene veya kendi API anahtarını ekle.`
            : `Günlük sohbet limitine ulaştın (${currentQuota.chat_limit}/${currentQuota.chat_limit}). Yarın tekrar dene veya kendi API anahtarını ekle.`,
        quota: currentQuota,
      },
      429,
    );
  }

  const systemInstruction =
    typeof body.systemInstruction === "string" && body.systemInstruction.trim()
      ? body.systemInstruction.slice(0, 24000)
      : undefined;

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history: HistoryTurn[] = rawHistory
    .filter((item): item is HistoryTurn => {
      if (!item || typeof item !== "object") return false;
      const turn = item as Record<string, unknown>;
      return (turn.role === "user" || turn.role === "model") && typeof turn.text === "string" && turn.text.trim().length > 0;
    })
    .slice(-10)
    .map((item) => ({ role: item.role, text: item.text.slice(0, 4000) }));

  const contents = [
    ...history.map((turn) => ({ role: turn.role, parts: [{ text: turn.text }] })),
    { role: "user", parts: [{ text: input }] },
  ];

  const activeModels = await discoverActiveModels(geminiApiKey);
  const requestedModel = typeof body.model === "string" ? body.model.trim() : "";
  const candidateList =
    requestedModel && requestedModel !== "auto" && activeModels.includes(requestedModel)
      ? [requestedModel, ...activeModels.filter((m) => m !== requestedModel)]
      : activeModels;
  const modelsToTry = Array.from(new Set(candidateList)).slice(0, MAX_MODEL_ATTEMPTS);

  const baseGenerationConfig: Record<string, unknown> = {
    maxOutputTokens: mode === "program" ? 2048 : 700,
    temperature: mode === "program" ? 0.5 : 0.7,
  };

  if (body.responseFormat && typeof body.responseFormat === "object") {
    const rf = body.responseFormat as Record<string, unknown>;
    if (rf.mime_type === "application/json" && rf.schema && typeof rf.schema === "object") {
      baseGenerationConfig.responseMimeType = "application/json";
      baseGenerationConfig.responseSchema = rf.schema;
    }
  }

  let lastErrorText = "Gemini yanıtı alınamadı.";
  let lastStatus = 502;

  for (const modelId of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const thinkingConfig = attempt === 0 ? buildThinkingConfig(modelId) : undefined;
      const payload: Record<string, unknown> = {
        contents,
        generationConfig: thinkingConfig
          ? { ...baseGenerationConfig, thinkingConfig }
          : baseGenerationConfig,
      };
      if (systemInstruction) {
        payload.systemInstruction = { parts: [{ text: systemInstruction }] };
      }

      try {
        const response = await fetch(
          `${API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`,
          {
            method: "POST",
            headers: {
              Accept: "application/json",
              "Content-Type": "application/json",
              "x-goog-api-key": geminiApiKey,
            },
            body: JSON.stringify(payload),
          },
        );

        const result = (await response.json().catch(() => ({}))) as {
          candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
          error?: { message?: string };
        };

        if (!response.ok) {
          lastStatus = response.status;
          lastErrorText = result.error?.message?.slice(0, 220) || `HTTP ${response.status}`;

          if (attempt === 0 && thinkingConfig && isThinkingConfigError(response.status, lastErrorText)) {
            thinkingUnsupported.add(modelId);
            continue;
          }
          if (response.status === 404) {
            cachedModels = null;
            break;
          }
          if (response.status === 429 || response.status >= 500) {
            break;
          }
          return jsonResponse({ error: `AI isteği başarısız oldu: ${lastErrorText}`, quota: currentQuota }, 502);
        }

        const text = extractText(result);
        if (!text) {
          lastErrorText = "AI boş yanıt döndürdü.";
          break;
        }

        const { data: updatedQuotaData, error: consumeErr } = await supabase.rpc("consume_ai_quota", {
          p_kind: mode,
        });
        const updatedQuota = !consumeErr && updatedQuotaData
          ? (updatedQuotaData as QuotaResult)
          : currentQuota;

        return jsonResponse({ text, model: modelId, quota: updatedQuota });
      } catch {
        lastErrorText = "Gemini sunucusuna ulaşılamadı.";
        lastStatus = 502;
        break;
      }
    }
  }

  return jsonResponse(
    { error: lastErrorText, quota: currentQuota },
    lastStatus >= 500 ? 502 : lastStatus,
  );
});
