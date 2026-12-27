import { sanitizeApiKey, type GeminiModelOption } from '@/ai/settings';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MODELS_TIMEOUT_MS = 45_000;
const REQUEST_TIMEOUT_MS = 120_000;

export type GeminiResponseFormat = {
  type: 'text';
  mime_type: 'application/json';
  schema: Record<string, unknown>;
};

export type GeminiHistoryTurn = {
  role: 'user' | 'model';
  text: string;
};

export type GeminiRequest = {
  apiKey: string;
  model: string;
  input: string;
  history?: GeminiHistoryTurn[];
  systemInstruction?: string;
  responseFormat?: GeminiResponseFormat;
  maxOutputTokens?: number;
  signal?: AbortSignal;
};

export type GeminiReply = {
  text: string;
  model: string;
};

type RawModelEntry = {
  name?: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
};

type ListModelsResponse = {
  models?: RawModelEntry[];
  error?: { code?: number; message?: string; status?: string };
};

type GenerateContentResponse = {
  candidates?: {
    content?: {
      parts?: { text?: string; thought?: boolean }[];
    };
    finishReason?: string;
  }[];
  promptFeedback?: {
    blockReason?: string;
  };
  error?: { code?: number; message?: string; status?: string };
};

export class GeminiApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
  }
}

const EXCLUDED_MODEL_PATTERNS = [
  'embedding',
  'imagen',
  'veo',
  'lyria',
  'tts',
  'transcribe',
  'audio',
  'live',
  'image',
  'banana',
  'genie',
  'robotics',
  'computer-use',
  'deep-research',
  'aqa',
  'learnlm',
  'bisociative',
  'decision',
];

function isTextChatModel(entry: RawModelEntry): boolean {
  const id = (entry.name ?? '').replace(/^models\//, '').toLowerCase();
  if (!id || !id.includes('gemini')) return false;
  if (!Array.isArray(entry.supportedGenerationMethods)) return false;
  if (!entry.supportedGenerationMethods.includes('generateContent')) return false;
  return !EXCLUDED_MODEL_PATTERNS.some((pattern) => id.includes(pattern));
}

function scoreModelPriority(id: string): number {
  const lower = id.toLowerCase();
  let score = 0;

  // Hızlı, düşük gecikmeli ve ücretsiz kota dostu Flash / Helium modellerini öne al.
  if (lower === 'gemini-helium') score += 200;
  else if (lower.includes('flash') && !lower.includes('lite') && !lower.includes('exp') && !lower.includes('thinking')) score += 160;
  else if (lower.includes('flash-lite') && !lower.includes('exp')) score += 140;
  else if (lower.includes('hydrogen')) score += 130;
  else if (lower.includes('flash')) score += 110;
  else if (lower.includes('pro')) score += 80;

  const versionMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
  if (versionMatch) {
    score += Math.round(parseFloat(versionMatch[1]) * 10);
  }

  if (/\d{2}-\d{4}|\d{4}-\d{2}|-\d{3}$/.test(lower)) score -= 25;
  if (lower.includes('preview')) score -= 10;
  if (lower.includes('exp')) score -= 30;

  return score;
}

function keyHint(cleanKey: string): string {
  if (!cleanKey) return 'boş';
  const prefix = cleanKey.slice(0, 4);
  return `${prefix}… (${cleanKey.length} karakter)`;
}

function isInvalidApiKeyMessage(rawMessage?: string): boolean {
  if (!rawMessage) return false;
  return /api key not valid|api_key_invalid|invalid api key/i.test(rawMessage);
}

function formatFriendlyError(status: number, rawMessage?: string, cleanKey?: string): string {
  const shortRaw = rawMessage ? rawMessage.slice(0, 220) : '';
  if (status === 400 && isInvalidApiKeyMessage(shortRaw)) {
    const hint = cleanKey ? ` [Anahtar: ${keyHint(cleanKey)}]` : '';
    return `API anahtarı Google tarafından geçersiz sayıldı.${hint} Google AI Studio'dan kopyaladığın anahtarı kontrol et (yeni oluşturulan anahtarların aktifleşmesi 1 dakika sürebilir). (${shortRaw})`;
  }
  if (status === 401 || status === 403) {
    const hint = cleanKey ? ` [Anahtar: ${keyHint(cleanKey)}]` : '';
    return `API anahtarı doğrulanamadı veya erişim izni yok (HTTP ${status}).${hint}${shortRaw ? ` (${shortRaw})` : ''}`;
  }
  if (status === 404) {
    return `Seçili model bu hesapta bulunamadı.${shortRaw ? ` (${shortRaw})` : ''}`;
  }
  if (status === 429) {
    return `Ücretsiz kullanım kotası geçici olarak doldu. Birkaç saniye bekleyip tekrar dene veya başka bir model seç.${shortRaw ? ` (${shortRaw})` : ''}`;
  }
  if (status >= 500) {
    return `Gemini sunucusu hata döndürdü (HTTP ${status}).${shortRaw ? ` (${shortRaw})` : ' Kısa süre sonra tekrar dene.'}`;
  }
  return shortRaw ? `Gemini hatası (HTTP ${status}): ${shortRaw}` : `Gemini isteği başarısız oldu (HTTP ${status}).`;
}

function formatNetworkError(error: unknown, stage: string, externalSignal?: AbortSignal): GeminiApiError {
  if (error instanceof GeminiApiError) return error;
  if (error instanceof Error && error.name === 'AbortError') {
    if (externalSignal?.aborted) {
      return new GeminiApiError('İstek iptal edildi.');
    }
    return new GeminiApiError(`İstek zaman aşımına uğradı (${stage}). İnternet bağlantını kontrol edip tekrar dene.`);
  }
  const detail = error instanceof Error && error.message ? ` (${error.message.slice(0, 140)})` : '';
  return new GeminiApiError(`Gemini sunucusuna bağlanılamadı (${stage}). İnternet bağlantını kontrol et.${detail}`);
}

async function fetchWithTimeout(
  url: string,
  init: Omit<RequestInit, 'signal'>,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  if (externalSignal?.aborted) {
    const aborted = new Error('Aborted');
    aborted.name = 'AbortError';
    throw aborted;
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const racePromises: Promise<Response>[] = [
    // Android React Native whatwg-fetch üzerinde AbortController signal askıda kalma sorununu önlemek için
    // isteği doğrudan gönderip zaman aşımını ve iptali Promise.race ile yönet.
    fetch(url, init),
    new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        const err = new Error('Timeout');
        err.name = 'AbortError';
        reject(err);
      }, timeoutMs);
    }),
  ];

  if (externalSignal && typeof externalSignal.addEventListener === 'function') {
    racePromises.push(
      new Promise<never>((_, reject) => {
        onAbort = () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        };
        try {
          externalSignal.addEventListener('abort', onAbort);
        } catch {
          // Yoksay.
        }
      }),
    );
  }

  try {
    return await Promise.race(racePromises);
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    if (onAbort && externalSignal && typeof externalSignal.removeEventListener === 'function') {
      try {
        externalSignal.removeEventListener('abort', onAbort);
      } catch {
        // Yoksay.
      }
    }
  }
}

export async function listAvailableGeminiModels(
  apiKey: string,
  signal?: AbortSignal,
): Promise<GeminiModelOption[]> {
  const cleanKey = sanitizeApiKey(apiKey);
  if (!cleanKey) {
    throw new GeminiApiError('Devam etmek için kendi Gemini API anahtarını gir.');
  }

  try {
    const response = await fetchWithTimeout(
      `${API_BASE}/models?pageSize=100`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-goog-api-key': cleanKey,
        },
      },
      MODELS_TIMEOUT_MS,
      signal,
    );

    const payload = (await response.json().catch(() => ({}))) as ListModelsResponse;
    if (!response.ok) {
      throw new GeminiApiError(
        formatFriendlyError(response.status, payload.error?.message, cleanKey),
        response.status,
      );
    }

    const candidates = (payload.models ?? [])
      .filter(isTextChatModel)
      .map((entry) => {
        const id = (entry.name ?? '').replace(/^models\//, '');
        return {
          id,
          label: entry.displayName?.trim() || id,
          description: entry.description?.trim() || id,
          score: scoreModelPriority(id),
        };
      })
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

    const unique: GeminiModelOption[] = [];
    const seen = new Set<string>();
    for (const item of candidates) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      unique.push({
        id: item.id,
        label: item.label,
        description: item.description,
      });
      if (unique.length >= 8) break;
    }

    return unique;
  } catch (error) {
    throw formatNetworkError(error, 'model listesi', signal);
  }
}

function extractTextFromGenerateContent(payload: GenerateContentResponse): string {
  const parts = payload.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((part) => !part.thought && typeof part.text === 'string')
    .map((part) => part.text ?? '')
    .join('')
    .trim();
}

async function callGenerateContent(
  request: GeminiRequest,
  modelId: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<GeminiReply> {
  const cleanKey = sanitizeApiKey(request.apiKey);

  const contents = [
    ...(request.history ?? []).map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: request.input }],
    },
  ];

  const body: Record<string, unknown> = { contents };
  if (request.systemInstruction) {
    body.system_instruction = {
      parts: [{ text: request.systemInstruction }],
    };
  }

  const generationConfig: Record<string, unknown> = {};
  if (request.responseFormat) {
    generationConfig.responseMimeType = request.responseFormat.mime_type;
    generationConfig.responseSchema = request.responseFormat.schema;
  }
  if (typeof request.maxOutputTokens === 'number') {
    generationConfig.maxOutputTokens = request.maxOutputTokens;
  }
  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  try {
    const response = await fetchWithTimeout(
      `${API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`,
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-goog-api-key': cleanKey,
        },
        body: JSON.stringify(body),
      },
      timeoutMs,
      request.signal,
    );

    const payload = (await response.json().catch(() => ({}))) as GenerateContentResponse;
    if (!response.ok) {
      throw new GeminiApiError(
        formatFriendlyError(response.status, payload.error?.message, cleanKey),
        response.status,
      );
    }

    const text = extractTextFromGenerateContent(payload);
    if (!text) {
      const reason = payload.promptFeedback?.blockReason ?? payload.candidates?.[0]?.finishReason;
      throw new GeminiApiError(
        reason
          ? `Gemini yanıt üretemedi (${reason}). Sorunu farklı şekilde yazıp tekrar dene.`
          : 'Gemini boş bir yanıt döndürdü. Sorunu biraz daha açık yazıp tekrar dene.',
      );
    }

    return { text, model: modelId };
  } catch (error) {
    throw formatNetworkError(error, modelId, request.signal);
  }
}

const RETRYABLE_STATUSES = new Set([404, 429, 500, 502, 503, 504]);

export async function createGeminiInteraction(request: GeminiRequest): Promise<GeminiReply> {
  const cleanKey = sanitizeApiKey(request.apiKey);
  if (!cleanKey) {
    throw new GeminiApiError('Devam etmek için Ayarlar ekranından kendi Gemini API anahtarını ekle.');
  }

  let availableCache: GeminiModelOption[] | null = null;
  const loadAvailable = async () => {
    if (availableCache !== null) return availableCache;
    availableCache = await listAvailableGeminiModels(cleanKey, request.signal).catch(() => []);
    return availableCache;
  };

  let targetModel = request.model.trim();
  if (!targetModel || targetModel === 'auto') {
    const available = await loadAvailable();
    if (available.length === 0) {
      throw new GeminiApiError('Bu API anahtarı için kullanılabilir bir Gemini metin modeli bulunamadı.');
    }
    targetModel = available[0].id;
  }

  try {
    return await callGenerateContent({ ...request, apiKey: cleanKey }, targetModel);
  } catch (error) {
    const retryable =
      error instanceof GeminiApiError &&
      !isInvalidApiKeyMessage(error.message) &&
      error.status !== undefined &&
      (RETRYABLE_STATUSES.has(error.status) || error.status === 400);

    if (!retryable) {
      throw error;
    }

    // Seçili model yoğun (503), kota dolu (429) veya erişilemezse hesaptaki sıradaki 3 modeli otomatik dene.
    const available = await loadAvailable();
    const fallbacks = available
      .map((item) => item.id)
      .filter((id) => id !== targetModel)
      .slice(0, 3);

    let lastError: unknown = error;
    for (const fallbackModel of fallbacks) {
      try {
        return await callGenerateContent({ ...request, apiKey: cleanKey }, fallbackModel);
      } catch (nextError) {
        lastError = nextError;
        if (nextError instanceof GeminiApiError && isInvalidApiKeyMessage(nextError.message)) {
          throw nextError;
        }
      }
    }

    throw lastError;
  }
}

export async function testGeminiConnection(
  apiKey: string,
  preferredModel?: string,
): Promise<{ model: string; models: GeminiModelOption[]; reply: string }> {
  const cleanKey = sanitizeApiKey(apiKey);
  // 1. Model listesi çağrısı API anahtarını doğrudan doğrular ve hesaptaki canlı modelleri döner.
  const models = await listAvailableGeminiModels(cleanKey);
  if (models.length === 0) {
    throw new GeminiApiError('Bu API anahtarı için kullanılabilir bir Gemini metin modeli bulunamadı.');
  }

  const chosen =
    preferredModel && preferredModel !== 'auto' && models.some((item) => item.id === preferredModel)
      ? preferredModel
      : models[0].id;

  // 2. Kısa bir yanıt testi yap; model listesi zaten doğrulandığı için yalnızca hızlı yanıt kontrolü uygula.
  try {
    const result = await callGenerateContent(
      {
        apiKey: cleanKey,
        model: chosen,
        input: 'Tamam yaz.',
        maxOutputTokens: 32,
      },
      chosen,
      30_000,
    );
    return {
      model: result.model,
      models,
      reply: result.text,
    };
  } catch (error) {
    // Anahtar/kota/yetki hatası ise kullanıcıya bildir; sadece ilk ping yavaş kaldıysa doğrulanmış modelle bağlan.
    if (error instanceof GeminiApiError && error.status !== undefined) {
      throw error;
    }
    return {
      model: chosen,
      models,
      reply: 'Bağlantı doğrulandı.',
    };
  }
}
