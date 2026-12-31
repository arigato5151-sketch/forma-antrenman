import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import catalog from '../../assets/catalog/exercises.json';

export const DEFAULT_VIDEO_CDN_BASE_URL =
  'https://github.com/arigato5151-sketch/forma-antrenman/releases/download/media-v1';

const MIN_VALID_VIDEO_BYTES = 1024;
const ESTIMATED_TOTAL_BYTES = 109_370_000;
const VIDEO_DIR_NAME = 'exercise-videos';

type CatalogItem = { id: string };
const allExerciseIds: string[] = (catalog as CatalogItem[]).map((item) => item.id);
const inflightDownloads = new Map<string, Promise<string | null>>();

export type OfflineVideoStats = {
  cachedCount: number;
  totalCount: number;
  cachedBytes: number;
  estimatedTotalBytes: number;
};

export type OfflineDownloadProgress = {
  done: number;
  total: number;
  failed: number;
  cachedBytes: number;
  aborted: boolean;
};

function sanitizeExerciseId(exerciseId: string): string {
  return exerciseId.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function getVideoCdnBaseUrl(override?: string): string {
  const envUrl =
    typeof process !== 'undefined' && process.env
      ? process.env.EXPO_PUBLIC_VIDEO_CDN_BASE_URL
      : undefined;
  return (override ?? envUrl ?? DEFAULT_VIDEO_CDN_BASE_URL).trim().replace(/\/+$/, '');
}

export function getRemoteVideoUrl(exerciseId: string, baseUrl?: string): string {
  return `${getVideoCdnBaseUrl(baseUrl)}/${encodeURIComponent(exerciseId)}-kas.mp4`;
}

export function getAllVideoExerciseIds(): readonly string[] {
  return allExerciseIds;
}

function getVideoDirectory(): Directory {
  const dir = new Directory(Paths.document, VIDEO_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getTargetFile(exerciseId: string): File {
  const safeId = sanitizeExerciseId(exerciseId);
  return new File(getVideoDirectory(), `${safeId}-kas.mp4`);
}

function getPartFile(exerciseId: string): File {
  const safeId = sanitizeExerciseId(exerciseId);
  return new File(getVideoDirectory(), `${safeId}-kas.mp4.part`);
}

export function getCachedVideoUri(exerciseId: string): string | null {
  if (Platform.OS === 'web') return null;
  try {
    const file = getTargetFile(exerciseId);
    if (file.exists && file.size > MIN_VALID_VIDEO_BYTES) {
      return file.uri;
    }
    return null;
  } catch {
    return null;
  }
}

async function downloadVideoAtomically(exerciseId: string, baseUrl?: string): Promise<string | null> {
  const partFile = getPartFile(exerciseId);
  const targetFile = getTargetFile(exerciseId);
  const remoteUrl = getRemoteVideoUrl(exerciseId, baseUrl);

  try {
    if (partFile.exists) {
      partFile.delete();
    }
    await File.downloadFileAsync(remoteUrl, partFile, { idempotent: true });

    if (!partFile.exists || partFile.size <= MIN_VALID_VIDEO_BYTES) {
      if (partFile.exists) {
        partFile.delete();
      }
      return null;
    }

    if (targetFile.exists) {
      targetFile.delete();
    }
    await partFile.move(targetFile);
    return targetFile.uri;
  } catch {
    try {
      if (partFile.exists) {
        partFile.delete();
      }
    } catch {
      // Geçici dosya temizliği başarısız olursa yoksay.
    }
    return null;
  }
}

export async function ensureVideoCached(exerciseId: string, baseUrl?: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return getRemoteVideoUrl(exerciseId, baseUrl);
  }

  const cached = getCachedVideoUri(exerciseId);
  if (cached) return cached;

  const existing = inflightDownloads.get(exerciseId);
  if (existing) return existing;

  const task = downloadVideoAtomically(exerciseId, baseUrl).finally(() => {
    inflightDownloads.delete(exerciseId);
  });
  inflightDownloads.set(exerciseId, task);
  return task;
}

export async function getOfflineVideoStats(): Promise<OfflineVideoStats> {
  const totalCount = allExerciseIds.length;
  if (Platform.OS === 'web') {
    return {
      cachedCount: 0,
      totalCount,
      cachedBytes: 0,
      estimatedTotalBytes: ESTIMATED_TOTAL_BYTES,
    };
  }
  try {
    const dir = getVideoDirectory();
    let cachedCount = 0;
    let cachedBytes = 0;
    for (const entry of dir.list()) {
      if (entry instanceof File && entry.name.endsWith('-kas.mp4') && entry.size > MIN_VALID_VIDEO_BYTES) {
        cachedCount += 1;
        cachedBytes += entry.size;
      }
    }
    return {
      cachedCount,
      totalCount,
      cachedBytes,
      estimatedTotalBytes: ESTIMATED_TOTAL_BYTES,
    };
  } catch {
    return {
      cachedCount: 0,
      totalCount,
      cachedBytes: 0,
      estimatedTotalBytes: ESTIMATED_TOTAL_BYTES,
    };
  }
}

export async function downloadAllOfflineVideos(options?: {
  onProgress?: (progress: OfflineDownloadProgress) => void;
  signal?: AbortSignal;
  concurrency?: number;
  baseUrl?: string;
}): Promise<OfflineDownloadProgress> {
  const total = allExerciseIds.length;
  if (Platform.OS === 'web') {
    const result: OfflineDownloadProgress = { done: 0, total, failed: 0, cachedBytes: 0, aborted: false };
    options?.onProgress?.(result);
    return result;
  }

  const initialStats = await getOfflineVideoStats();
  let done = 0;
  let failed = 0;
  let cachedBytes = initialStats.cachedBytes;
  let aborted = false;

  const missing: string[] = [];
  for (const id of allExerciseIds) {
    if (getCachedVideoUri(id)) {
      done += 1;
    } else {
      missing.push(id);
    }
  }

  const emit = () => {
    options?.onProgress?.({ done, total, failed, cachedBytes, aborted });
  };
  emit();

  const concurrency = Math.max(1, Math.min(8, Math.floor(options?.concurrency ?? 4)));
  let cursor = 0;

  const worker = async () => {
    while (cursor < missing.length) {
      if (options?.signal?.aborted) {
        aborted = true;
        return;
      }
      const currentIndex = cursor;
      cursor += 1;
      const exerciseId = missing[currentIndex];
      const uri = await ensureVideoCached(exerciseId, options?.baseUrl);
      if (options?.signal?.aborted) {
        aborted = true;
      }
      if (uri) {
        done += 1;
        try {
          const downloadedFile = getTargetFile(exerciseId);
          if (downloadedFile.exists) {
            cachedBytes += downloadedFile.size;
          }
        } catch {
          // Boyut okunamazsa sayaç hatası oluşturma.
        }
      } else {
        failed += 1;
      }
      emit();
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, () => worker()));
  if (options?.signal?.aborted) {
    aborted = true;
    emit();
  }
  return { done, total, failed, cachedBytes, aborted };
}

export async function clearOfflineVideoCache(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const dir = getVideoDirectory();
    for (const entry of dir.list()) {
      if (entry instanceof File && (entry.name.endsWith('.mp4') || entry.name.endsWith('.part'))) {
        entry.delete();
      }
    }
  } catch {
    // Temizleme hatasını yutma yerine üst katman yenilemesi stats gösterir.
  }
}
