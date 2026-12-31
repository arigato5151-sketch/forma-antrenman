import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_MODELS = [
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
] as const;

type HistoryTurn = { role: "user" | "model"; text: string };
type QuotaResult = {
  allowed?: boolean;
  chat_used: number;
  chat_limit: number;
  program_used: number;
  program_limit: number;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function buildThinkingConfig(modelId: string) {
  if (modelId.startsWith("gemini-2.5")) {
    return { thinkingBudget: 0 };
  }
  return undefined;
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

  const { data: quotaData, error: quotaErr } = await supabase.rpc("consume_ai_quota", {
    p_kind: mode,
  });
  if (quotaErr || !quotaData) {
    return jsonResponse({ error: "Kota kontrolü başarısız oldu." }, 500);
  }
  const quota = quotaData as QuotaResult;
  if (!quota.allowed) {
    return jsonResponse(
      {
        error:
          mode === "program"
            ? `Günlük program oluşturma limitine ulaştın (${quota.program_limit}/${quota.program_limit}). Yarın tekrar dene veya kendi API anahtarını ekle.`
            : `Günlük sohbet limitine ulaştın (${quota.chat_limit}/${quota.chat_limit}). Yarın tekrar dene veya kendi API anahtarını ekle.`,
        quota,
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

  const requestedModel = typeof body.model === "string" ? body.model.trim() : "";
  const modelsToTry = ALLOWED_MODELS.includes(requestedModel as (typeof ALLOWED_MODELS)[number])
    ? [requestedModel, ...ALLOWED_MODELS.filter((m) => m !== requestedModel)]
    : [...ALLOWED_MODELS];

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: mode === "program" ? 2048 : 700,
    temperature: mode === "program" ? 0.5 : 0.7,
  };

  if (body.responseFormat && typeof body.responseFormat === "object") {
    const rf = body.responseFormat as Record<string, unknown>;
    if (rf.mime_type === "application/json" && rf.schema && typeof rf.schema === "object") {
      generationConfig.responseMimeType = "application/json";
      generationConfig.responseSchema = rf.schema;
    }
  }

  let lastErrorText = "Gemini yanıtı alınamadı.";
  let lastStatus = 502;

  for (const modelId of modelsToTry) {
    const thinkingConfig = buildThinkingConfig(modelId);
    const payload: Record<string, unknown> = {
      contents,
      generationConfig: thinkingConfig
        ? { ...generationConfig, thinkingConfig }
        : generationConfig,
    };
    if (systemInstruction) {
      payload.systemInstruction = { parts: [{ text: systemInstruction }] };
    }

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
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
        lastErrorText = result.error?.message?.slice(0, 200) || `HTTP ${response.status}`;
        if (response.status === 429 || response.status >= 500 || response.status === 404) {
          continue;
        }
        return jsonResponse({ error: `AI isteği başarısız oldu: ${lastErrorText}`, quota }, 502);
      }

      const parts = result.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((part) => !part.thought && typeof part.text === "string")
        .map((part) => part.text ?? "")
        .join("")
        .trim();

      if (!text) {
        lastErrorText = "AI boş yanıt döndürdü.";
        continue;
      }

      return jsonResponse({ text, model: modelId, quota });
    } catch {
      lastErrorText = "Gemini sunucusuna ulaşılamadı.";
      lastStatus = 502;
    }
  }

  return jsonResponse({ error: lastErrorText, quota }, lastStatus >= 500 ? 502 : lastStatus);
});
