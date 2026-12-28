import type { SQLiteDatabase } from 'expo-sqlite';

import { deleteAppSetting, getAppSetting, setAppSetting } from '@/db/database';

export const GEMINI_API_KEY_STUDIO_URL = 'https://aistudio.google.com/apikey';

export type GeminiModelOption = {
  id: string;
  label: string;
  description: string;
};

export const FALLBACK_GEMINI_MODELS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash-Lite',
    description: 'En hızlı · Düşük gecikme ve yüksek ücretsiz kota',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    description: 'Dengeli · Hızlı sohbet ve kaliteli program üretimi',
  },
  {
    id: 'gemini-2.0-flash',
    label: 'Gemini 2.0 Flash',
    description: 'Stabil · Hızlı klasik Flash modeli',
  },
] as const;

export const DEFAULT_GEMINI_MODEL = 'auto';

const KEY_API_KEY = 'ai.gemini.api_key';
const KEY_MODEL = 'ai.gemini.model';
const KEY_MODELS_CACHE = 'ai.gemini.models_cache';

export type GeminiSettings = {
  apiKey: string;
  model: string;
  cachedModels: GeminiModelOption[];
};

export function sanitizeApiKey(raw: string): string {
  // Yalnızca boşluk, satır sonu ve ASCII-dışı görünmez karakterleri temizle;
  // hem yeni "AQ...." (nokta içeren) hem eski "AIza..." anahtarlarını bozmadan koru.
  return raw.replace(/[^\x21-\x7E]/g, '');
}

export async function readGeminiSettings(db: SQLiteDatabase): Promise<GeminiSettings> {
  const [apiKey, model, cachedRaw] = await Promise.all([
    getAppSetting(db, KEY_API_KEY),
    getAppSetting(db, KEY_MODEL),
    getAppSetting(db, KEY_MODELS_CACHE),
  ]);

  let cachedModels: GeminiModelOption[] = [];
  if (cachedRaw) {
    try {
      const parsed = JSON.parse(cachedRaw) as unknown;
      if (Array.isArray(parsed)) {
        cachedModels = parsed.filter(
          (item): item is GeminiModelOption =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as GeminiModelOption).id === 'string' &&
            typeof (item as GeminiModelOption).label === 'string',
        );
      }
    } catch {
      cachedModels = [];
    }
  }

  return {
    apiKey: sanitizeApiKey(apiKey ?? ''),
    model: model?.trim() || DEFAULT_GEMINI_MODEL,
    cachedModels,
  };
}

export async function saveGeminiSettings(
  db: SQLiteDatabase,
  settings: { apiKey: string; model: string; cachedModels?: GeminiModelOption[] },
) {
  const trimmedKey = sanitizeApiKey(settings.apiKey);
  const trimmedModel = settings.model.trim() || DEFAULT_GEMINI_MODEL;

  if (trimmedKey) {
    await setAppSetting(db, KEY_API_KEY, trimmedKey);
  } else {
    await deleteAppSetting(db, KEY_API_KEY);
  }
  await setAppSetting(db, KEY_MODEL, trimmedModel);

  if (settings.cachedModels) {
    await setAppSetting(db, KEY_MODELS_CACHE, JSON.stringify(settings.cachedModels));
  }
}

export async function clearGeminiApiKey(db: SQLiteDatabase) {
  await Promise.all([
    deleteAppSetting(db, KEY_API_KEY),
    deleteAppSetting(db, KEY_MODELS_CACHE),
  ]);
}
