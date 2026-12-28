import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

export function makeBackupFilename(email?: string | null): string {
  const now = new Date();
  const datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (email) {
    const slug = email
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20);
    if (slug) return `forma-yedek-${slug}-${datePart}.json`;
  }
  return `forma-yedek-${datePart}.json`;
}

export async function exportBackupToFile(
  json: string,
  filename: string,
): Promise<{ method: 'download' | 'share'; filename: string }> {
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { method: 'download', filename };
  }

  const file = new File(Paths.cache, filename);
  if (!file.exists) {
    file.create({ overwrite: true });
  }
  await file.write(json);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'FORMA Yedeğini Kaydet veya Paylaş',
      UTI: 'public.json',
    });
    return { method: 'share', filename };
  }

  await Share.share({
    title: filename,
    message: json,
  });
  return { method: 'share', filename };
}

export async function pickBackupFileText(): Promise<string | null> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return new Promise<string | null>((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      let settled = false;

      const finish = (value: string | null) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(value);
      };

      input.onchange = () => {
        const selected = input.files?.[0];
        if (!selected) {
          finish(null);
          return;
        }
        selected
          .text()
          .then((text) => finish(text))
          .catch((error: unknown) => {
            if (settled) return;
            settled = true;
            input.remove();
            reject(error instanceof Error ? error : new Error('Dosya okunamadı.'));
          });
      };

      input.oncancel = () => finish(null);
      input.style.display = 'none';
      document.body.appendChild(input);
      input.click();
    });
  }

  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  const file = new File(asset.uri);
  return file.text();
}
