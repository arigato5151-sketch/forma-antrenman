import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type StringStorageAdapter = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const DEFAULT_CHUNK_SIZE = 1800;

function safeKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function createChunkedSecureStorage(
  adapter: StringStorageAdapter,
  chunkSize = DEFAULT_CHUNK_SIZE,
): StringStorageAdapter {
  const countKeyFor = (key: string) => `${safeKey(key)}.chunks`;
  const chunkKeyFor = (key: string, index: number) => `${safeKey(key)}.chunk.${index}`;

  const clearOldChunks = async (key: string, count: number) => {
    for (let i = 0; i < count; i += 1) {
      await adapter.removeItem(chunkKeyFor(key, i)).catch(() => {});
    }
  };

  return {
    async getItem(key: string): Promise<string | null> {
      const countRaw = await adapter.getItem(countKeyFor(key));
      if (!countRaw) {
        return adapter.getItem(safeKey(key));
      }
      const count = Number(countRaw);
      if (!Number.isSafeInteger(count) || count <= 0 || count > 200) {
        return null;
      }
      const parts: string[] = [];
      for (let i = 0; i < count; i += 1) {
        const chunk = await adapter.getItem(chunkKeyFor(key, i));
        if (chunk === null) return null;
        parts.push(chunk);
      }
      return parts.join('');
    },

    async setItem(key: string, value: string): Promise<void> {
      const previousRaw = await adapter.getItem(countKeyFor(key));
      const previousCount = previousRaw ? Math.max(0, Number(previousRaw) || 0) : 0;

      if (value.length <= chunkSize) {
        await clearOldChunks(key, previousCount);
        await adapter.removeItem(countKeyFor(key)).catch(() => {});
        await adapter.setItem(safeKey(key), value);
        return;
      }

      const chunks: string[] = [];
      for (let offset = 0; offset < value.length; offset += chunkSize) {
        chunks.push(value.slice(offset, offset + chunkSize));
      }

      for (let i = 0; i < chunks.length; i += 1) {
        await adapter.setItem(chunkKeyFor(key, i), chunks[i]);
      }
      await adapter.setItem(countKeyFor(key), String(chunks.length));
      await adapter.removeItem(safeKey(key)).catch(() => {});

      if (previousCount > chunks.length) {
        for (let i = chunks.length; i < previousCount; i += 1) {
          await adapter.removeItem(chunkKeyFor(key, i)).catch(() => {});
        }
      }
    },

    async removeItem(key: string): Promise<void> {
      const countRaw = await adapter.getItem(countKeyFor(key));
      const count = countRaw ? Math.max(0, Number(countRaw) || 0) : 0;
      await clearOldChunks(key, count);
      await adapter.removeItem(countKeyFor(key)).catch(() => {});
      await adapter.removeItem(safeKey(key)).catch(() => {});
    },
  };
}

const nativeAdapter: StringStorageAdapter = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  removeItem: (key) => SecureStore.deleteItemAsync(key),
};

const webAdapter: StringStorageAdapter = {
  async getItem(key) {
    try {
      return typeof window !== 'undefined' && window.localStorage
        ? window.localStorage.getItem(key)
        : null;
    } catch {
      return null;
    }
  },
  async setItem(key, value) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Tarayıcı depolama erişimi engellendiyse yoksay.
    }
  },
  async removeItem(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Yoksay.
    }
  },
};

export const cloudAuthStorage: StringStorageAdapter =
  Platform.OS === 'web' ? webAdapter : createChunkedSecureStorage(nativeAdapter);
