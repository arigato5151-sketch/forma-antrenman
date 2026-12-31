import { sanitizeApiKey, type GeminiModelOption } from '@/ai/settings';
import { sha256Hex } from '@/auth/crypto';

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MODELS_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_MS = 45_000;
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

export type ThinkingMode = 'off' | 'low';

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
  cachedModels?: GeminiModelOption[];
  thinkingMode?: ThinkingMode;
  onChunk?: (accumulatedText: string) => void;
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

const modelListCache = new Map<string, { models: GeminiModelOption[]; expiresAt: number }>();
const thinkingUnsupportedModels = new Set<string>();

export function clearGeminiMemoryCache(): void {
  modelListCache.clear();
  thinkingUnsupportedModels.clear();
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

export function scoreModelPriority(id: string): number {
  const lower = id.toLowerCase();
  let score = 0;

  // Düşük gecikmeli ve hızlı Flash-Lite / Flash modellerini en üste al.
  if (lower.includes('flash-lite') && !lower.includes('exp') && !lower.includes('thinking')) {
    score += 210;
  } else if (lower.includes('flash') && !lower.includes('lite') && !lower.includes('exp') && !lower.includes('thinking')) {
    score += 190;
  } else if (lower.includes('flash')) {
    score += 120;
  } else if (lower.includes('pro')) {
    score += 60;
  }

  if (lower === 'gemini-2.0-flash') score += 3;

  const versionMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
  if (versionMatch) {
    score += Math.round(parseFloat(versionMatch[1]) * 10);
  }

  if (lower.includes('thinking')) score -= 80;
  if (/\d{2}-\d{4}|\d{4}-\d{2}|-\d{3}$/.test(lower)) score -= 25;
  if (lower.includes('preview')) score -= 15;
  if (lower.includes('exp')) score -= 40;

  return score;
}

export function buildThinkingConfig(
  modelId: string,
  mode: ThinkingMode = 'off',
): Record<string, unknown> | undefined {
  const lower = modelId.toLowerCase();
  if (lower.includes('gemini-2.5-pro')) {
    return { thinkingBudget: 128 };
  }
  if (lower.includes('gemini-2.5')) {
    return mode === 'low' ? { thinkingBudget: 256 } : { thinkingBudget: 0 };
  }
  if (
    lower.includes('gemini-3') ||
    lower.includes('gemini-4') ||
    lower.includes('helium') ||
    lower.includes('hydrogen')
  ) {
    return mode === 'low' ? { thinkingLevel: 'LOW' } : { thinkingLevel: 'MINIMAL' };
  }
  return undefined;
}

function isThinkingConfigError(status: number | undefined, message: string): boolean {
  return status === 400 && /thinking|unknown name|thinkingbudget|thinkinglevel/i.test(message);
}

function isInvalidApiKeyMessage(rawMessage?: string): boolean {
  if (!rawMessage) return false;
  return /api key not valid|api_key_invalid|invalid api key/i.test(rawMessage);
}

function formatFriendlyError(status: number, rawMessage?: string): string {
  const shortRaw = rawMessage ? rawMessage.slice(0, 220) : '';
  if (status === 400 && isInvalidApiKeyMessage(shortRaw)) {
    return `API anahtarı Google tarafından geçersiz sayıldı. Google AI Studio'dan kopyaladığın anahtarı kontrol et (yeni oluşturulan anahtarların aktifleşmesi 1 dakika sürebilir). (${shortRaw})`;
  }
  if (status === 401 || status === 403) {
    return `API anahtarı doğrulanamadı veya erişim izni yok (HTTP ${status}).${shortRaw ? ` (${shortRaw})` : ''}`;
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

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const racePromises: Promise<Response>[] = [
    // Gerçek ağ iptali için AbortController signal'i iletirken, platform fetch signal'i yoksayarsa
    // Promise.race ile askıda kalmayı da önle.
    fetch(url, controller ? { ...init, signal: controller.signal } : init),
    new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        try {
          controller?.abort();
        } catch {
          // Yoksay.
        }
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
          try {
            controller?.abort();
          } catch {
            // Yoksay.
          }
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
  forceRefresh = false,
): Promise<GeminiModelOption[]> {
  const cleanKey = sanitizeApiKey(apiKey);
  if (!cleanKey) {
    throw new GeminiApiError('Devam etmek için kendi Gemini API anahtarını gir.');
  }

  const cacheKey = sha256Hex(cleanKey);

  if (!forceRefresh) {
    const cached = modelListCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() && cached.models.length > 0) {
      return cached.models;
    }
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
        formatFriendlyError(response.status, payload.error?.message),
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

    if (unique.length > 0) {
      modelListCache.set(cacheKey, {
        models: unique,
        expiresAt: Date.now() + MODEL_CACHE_TTL_MS,
      });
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
    .join('');
}

function buildGenerateContentBody(
  request: GeminiRequest,
  modelId: string,
  includeThinking: boolean,
): Record<string, unknown> {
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
  if (includeThinking && !thinkingUnsupportedModels.has(modelId)) {
    const thinkingConfig = buildThinkingConfig(modelId, request.thinkingMode ?? 'off');
    if (thinkingConfig) {
      generationConfig.thinkingConfig = thinkingConfig;
    }
  }
  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  return body;
}

async function callGenerateContent(
  request: GeminiRequest,
  modelId: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  includeThinking = true,
): Promise<GeminiReply> {
  const cleanKey = sanitizeApiKey(request.apiKey);
  const body = buildGenerateContentBody(request, modelId, includeThinking);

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
      const rawMessage = payload.error?.message ?? '';
      if (includeThinking && isThinkingConfigError(response.status, rawMessage)) {
        thinkingUnsupportedModels.add(modelId);
        return callGenerateContent(request, modelId, timeoutMs, false);
      }
      throw new GeminiApiError(
        formatFriendlyError(response.status, rawMessage),
        response.status,
      );
    }

    const text = extractTextFromGenerateContent(payload).trim();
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

function callStreamGenerateContent(
  request: GeminiRequest,
  modelId: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  includeThinking = true,
): Promise<GeminiReply> {
  const cleanKey = sanitizeApiKey(request.apiKey);
  const body = buildGenerateContentBody(request, modelId, includeThinking);
  const onChunk = request.onChunk;

  return new Promise<GeminiReply>((resolve, reject) => {
    if (request.signal?.aborted) {
      reject(new GeminiApiError('İstek iptal edildi.'));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;
    let processedLength = 0;
    let lineBuffer = '';
    let accumulated = '';
    let lastReason: string | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let onAbort: (() => void) | undefined;

    const cleanup = () => {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      if (onAbort && request.signal && typeof request.signal.removeEventListener === 'function') {
        try {
          request.signal.removeEventListener('abort', onAbort);
        } catch {
          // Yoksay.
        }
      }
    };

    const fail = (error: GeminiApiError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') return;
      try {
        const chunk = JSON.parse(dataStr) as GenerateContentResponse;
        const chunkReason = chunk.promptFeedback?.blockReason ?? chunk.candidates?.[0]?.finishReason;
        if (chunkReason) lastReason = chunkReason;
        const piece = extractTextFromGenerateContent(chunk);
        if (piece) {
          accumulated += piece;
          onChunk?.(accumulated);
        }
      } catch {
        // Tamamlanmamış veya JSON dışı satırı yoksay.
      }
    };

    const consumeIncremental = (flush = false) => {
      const fullText = xhr.responseText ?? '';
      if (fullText.length > processedLength) {
        lineBuffer += fullText.slice(processedLength);
        processedLength = fullText.length;
        const lines = lineBuffer.split(/\r?\n/);
        lineBuffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine(line);
        }
      }
      if (flush && lineBuffer.trim()) {
        processLine(lineBuffer);
        lineBuffer = '';
      }
    };

    xhr.open('POST', `${API_BASE}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`, true);
    xhr.setRequestHeader('Accept', 'text/event-stream');
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('x-goog-api-key', cleanKey);

    xhr.onprogress = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        consumeIncremental(false);
      }
    };

    xhr.onload = () => {
      if (settled) return;
      if (xhr.status < 200 || xhr.status >= 300) {
        let rawMessage = '';
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as GenerateContentResponse;
          rawMessage = parsed.error?.message ?? '';
        } catch {
          rawMessage = (xhr.responseText ?? '').slice(0, 220);
        }
        if (includeThinking && isThinkingConfigError(xhr.status, rawMessage)) {
          settled = true;
          cleanup();
          thinkingUnsupportedModels.add(modelId);
          callStreamGenerateContent(request, modelId, timeoutMs, false).then(resolve, reject);
          return;
        }
        fail(new GeminiApiError(formatFriendlyError(xhr.status, rawMessage), xhr.status));
        return;
      }

      consumeIncremental(true);
      const finalText = accumulated.trim();
      if (!finalText) {
        fail(
          new GeminiApiError(
            lastReason
              ? `Gemini yanıt üretemedi (${lastReason}). Sorunu farklı şekilde yazıp tekrar dene.`
              : 'Gemini boş bir yanıt döndürdü. Sorunu biraz daha açık yazıp tekrar dene.',
          ),
        );
        return;
      }

      settled = true;
      cleanup();
      resolve({ text: finalText, model: modelId });
    };

    xhr.onerror = () => {
      if (settled) return;
      // Akıştan henüz hiç metin gelmediyse normal tekil isteğe güvenli düşüş yap.
      if (!accumulated && !request.signal?.aborted) {
        settled = true;
        cleanup();
        callGenerateContent(request, modelId, timeoutMs, includeThinking).then(resolve, reject);
        return;
      }
      fail(new GeminiApiError(`Gemini sunucusuna bağlanılamadı (${modelId}). İnternet bağlantını kontrol et.`));
    };

    xhr.onabort = () => {
      fail(
        request.signal?.aborted
          ? new GeminiApiError('İstek iptal edildi.')
          : new GeminiApiError(`İstek zaman aşımına uğradı (${modelId}). İnternet bağlantını kontrol edip tekrar dene.`),
      );
    };

    timeoutId = setTimeout(() => {
      if (!settled) {
        xhr.abort();
      }
    }, timeoutMs);

    if (request.signal && typeof request.signal.addEventListener === 'function') {
      onAbort = () => {
        if (!settled) xhr.abort();
      };
      try {
        request.signal.addEventListener('abort', onAbort);
      } catch {
        // Yoksay.
      }
    }

    try {
      xhr.send(JSON.stringify(body));
    } catch {
      if (!accumulated) {
        settled = true;
        cleanup();
        callGenerateContent(request, modelId, timeoutMs, includeThinking).then(resolve, reject);
        return;
      }
      fail(new GeminiApiError(`Gemini sunucusuna bağlanılamadı (${modelId}).`));
    }
  });
}

async function runModelCall(request: GeminiRequest, modelId: string): Promise<GeminiReply> {
  if (request.onChunk && typeof XMLHttpRequest === 'function') {
    return callStreamGenerateContent(request, modelId);
  }
  return callGenerateContent(request, modelId);
}

const RETRYABLE_STATUSES = new Set([404, 429, 500, 502, 503, 504]);

export async function createGeminiInteraction(request: GeminiRequest): Promise<GeminiReply> {
  const cleanKey = sanitizeApiKey(request.apiKey);
  if (!cleanKey) {
    throw new GeminiApiError('Devam etmek için Ayarlar ekranından kendi Gemini API anahtarını ekle.');
  }

  let availableCache: GeminiModelOption[] | null =
    request.cachedModels && request.cachedModels.length > 0 ? request.cachedModels : null;
  const loadAvailable = async () => {
    if (availableCache !== null) return availableCache;
    availableCache = await listAvailableGeminiModels(cleanKey, request.signal).catch(() => []);
    return availableCache;
  };

  let targetModel = request.model.trim();
  if (!targetModel || targetModel === 'auto') {
    const memCached = modelListCache.get(sha256Hex(cleanKey));
    const available =
      request.cachedModels && request.cachedModels.length > 0
        ? request.cachedModels
        : memCached && memCached.expiresAt > Date.now() && memCached.models.length > 0
          ? memCached.models
          : await loadAvailable();
    if (available.length === 0) {
      throw new GeminiApiError('Bu API anahtarı için kullanılabilir bir Gemini metin modeli bulunamadı.');
    }
    targetModel = available[0].id;
  }

  try {
    return await runModelCall({ ...request, apiKey: cleanKey }, targetModel);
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
        return await runModelCall({ ...request, apiKey: cleanKey }, fallbackModel);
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
  const models = await listAvailableGeminiModels(cleanKey, undefined, true);
  if (models.length === 0) {
    throw new GeminiApiError('Bu API anahtarı için kullanılabilir bir Gemini metin modeli bulunamadı.');
  }

  const chosen =
    preferredModel && preferredModel !== 'auto' && models.some((item) => item.id === preferredModel)
      ? preferredModel
      : models[0].id;

  // 2. Kısa ve thinking kapalı yanıt testi yap.
  try {
    const result = await callGenerateContent(
      {
        apiKey: cleanKey,
        model: chosen,
        input: 'Tamam yaz.',
        maxOutputTokens: 16,
        thinkingMode: 'off',
      },
      chosen,
      15_000,
    );
    return {
      model: result.model,
      models,
      reply: result.text,
    };
  } catch (error) {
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
