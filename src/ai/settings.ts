import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';

import { clearGeminiMemoryCache } from '@/ai/gemini';
import { deleteAppSetting, getAppSetting, setAppSetting } from '@/db/database';

export const GEMINI_API_KEY_STUDIO_URL = 'https://aistudio.google.com/apikey';

export type GeminiModelOption = {
  id: string;
  label: string;
  description: string;
};

export const FALLBACK_GEMINI_MODELS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    description: 'Güncel · En hızlı ve dengeli sohbet + program modeli',
  },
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
] as const;

export const DEFAULT_GEMINI_MODEL = 'auto';

const KEY_API_KEY = 'ai.gemini.api_key';
const KEY_MODEL = 'ai.gemini.model';
const KEY_MODELS_CACHE = 'ai.gemini.models_cache';
const KEY_AUTH_MODE = 'auth.mode';
const KEY_AUTH_ACTIVE_ACCOUNT_ID = 'auth.active_account_id';
const SECURE_KEY_PREFIX = 'forma.gemini_key.';

function normalizeScopeId(rawId: string): string {
  return `acc_${rawId.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
}

export function accountKeyScope(accountId: string): string {
  return normalizeScopeId(accountId);
}

async function resolveKeyScope(db: SQLiteDatabase): Promise<string> {
  const [mode, activeId] = await Promise.all([
    getAppSetting(db, KEY_AUTH_MODE),
    getAppSetting(db, KEY_AUTH_ACTIVE_ACCOUNT_ID),
  ]);
  if (mode === 'account' && activeId) {
    return normalizeScopeId(activeId);
  }
  return 'guest';
}

function secureStorageKey(scope: string): string {
  return `${SECURE_KEY_PREFIX}${scope}`;
}

async function readScopedSecret(scope: string): Promise<string> {
  const storageKey = secureStorageKey(scope);
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(storageKey) ?? '';
      }
    } catch {
      return '';
    }
    return '';
  }
  try {
    return (await SecureStore.getItemAsync(storageKey)) ?? '';
  } catch {
    return '';
  }
}

async function writeScopedSecret(scope: string, value: string): Promise<void> {
  const storageKey = secureStorageKey(scope);
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(storageKey, value);
      }
    } catch {
      // Depolama erişimi engellendiyse sessizce geç.
    }
    return;
  }
  await SecureStore.setItemAsync(storageKey, value);
}

async function deleteScopedSecret(scope: string): Promise<void> {
  const storageKey = secureStorageKey(scope);
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      // Depolama erişimi engellendiyse sessizce geç.
    }
    return;
  }
  try {
    await SecureStore.deleteItemAsync(storageKey);
  } catch {
    // Kayıt yoksa veya silinemiyorsa sessizce geç.
  }
}

export async function migrateGeminiKeyScope(fromScope: string, toScope: string): Promise<void> {
  if (!fromScope || !toScope || fromScope === toScope) return;
  const existingTarget = sanitizeApiKey(await readScopedSecret(toScope));
  const sourceKey = sanitizeApiKey(await readScopedSecret(fromScope));
  if (sourceKey && !existingTarget) {
    await writeScopedSecret(toScope, sourceKey);
  }
  if (sourceKey) {
    await deleteScopedSecret(fromScope);
  }
  clearGeminiMemoryCache();
}

export async function resetGeminiSessionCache(db: SQLiteDatabase): Promise<void> {
  clearGeminiMemoryCache();
  await Promise.all([
    deleteAppSetting(db, KEY_API_KEY),
    deleteAppSetting(db, KEY_MODELS_CACHE),
  ]);
}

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
  const [scope, legacyApiKey, model, cachedRaw] = await Promise.all([
    resolveKeyScope(db),
    getAppSetting(db, KEY_API_KEY),
    getAppSetting(db, KEY_MODEL),
    getAppSetting(db, KEY_MODELS_CACHE),
  ]);

  let apiKey = sanitizeApiKey(await readScopedSecret(scope));
  const cleanedLegacy = sanitizeApiKey(legacyApiKey ?? '');

  // Eski sürümden SQLite içinde düz metin kalan anahtarı tek seferlik güvenli depoya taşı ve SQLite'tan sil.
  if (cleanedLegacy) {
    if (!apiKey) {
      await writeScopedSecret(scope, cleanedLegacy);
      apiKey = cleanedLegacy;
    }
    await deleteAppSetting(db, KEY_API_KEY);
  }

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
    apiKey,
    model: model?.trim() || DEFAULT_GEMINI_MODEL,
    cachedModels,
  };
}

export async function saveGeminiSettings(
  db: SQLiteDatabase,
  settings: { apiKey: string; model: string; cachedModels?: GeminiModelOption[] },
) {
  const scope = await resolveKeyScope(db);
  const trimmedKey = sanitizeApiKey(settings.apiKey);
  const trimmedModel = settings.model.trim() || DEFAULT_GEMINI_MODEL;

  if (trimmedKey) {
    await writeScopedSecret(scope, trimmedKey);
  } else {
    await deleteScopedSecret(scope);
    clearGeminiMemoryCache();
  }
  await deleteAppSetting(db, KEY_API_KEY);
  await setAppSetting(db, KEY_MODEL, trimmedModel);

  if (settings.cachedModels) {
    await setAppSetting(db, KEY_MODELS_CACHE, JSON.stringify(settings.cachedModels));
  }
}

export async function clearGeminiApiKey(db: SQLiteDatabase) {
  const scope = await resolveKeyScope(db);
  clearGeminiMemoryCache();
  await Promise.all([
    deleteScopedSecret(scope),
    deleteAppSetting(db, KEY_API_KEY),
    deleteAppSetting(db, KEY_MODELS_CACHE),
  ]);
}
