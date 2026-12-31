import test from 'node:test';
import assert from 'node:assert/strict';

import { loadTsModule } from './helpers/loadTs.mjs';

function createFakeFs(options = {}) {
  const files = new Map();
  const dirs = new Set();
  const calls = { downloads: 0, deletes: 0, moves: 0 };

  class FakeDirectory {
    constructor(...parts) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/').replace(/\/+/g, '/');
    }
    get exists() {
      return dirs.has(this.uri);
    }
    create() {
      dirs.add(this.uri);
    }
    list() {
      const prefix = this.uri + '/';
      const out = [];
      for (const [uri, entry] of files.entries()) {
        if (uri.startsWith(prefix)) {
          out.push(new FakeFile(this, uri.slice(prefix.length), entry));
        }
      }
      return out;
    }
  }

  class FakeFile {
    constructor(...parts) {
      const rawName = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/').replace(/\/+/g, '/');
      this.uri = rawName;
      this.name = rawName.split('/').pop() ?? '';
    }
    get exists() {
      return files.has(this.uri);
    }
    get size() {
      return files.get(this.uri)?.size ?? 0;
    }
    delete() {
      calls.deletes += 1;
      files.delete(this.uri);
    }
    async move(target) {
      calls.moves += 1;
      const entry = files.get(this.uri);
      files.delete(this.uri);
      if (entry) files.set(target.uri, entry);
    }
    static async downloadFileAsync(url, dest) {
      calls.downloads += 1;
      if (options.onDownload) {
        const size = await options.onDownload(url, dest);
        files.set(dest.uri, { size });
        return dest;
      }
      files.set(dest.uri, { size: options.defaultSize ?? 2048 });
      return dest;
    }
  }

  return {
    files,
    calls,
    mock: {
      Directory: FakeDirectory,
      File: FakeFile,
      Paths: { document: 'file:///docs' },
    },
  };
}

test('getVideoCdnBaseUrl ve getRemoteVideoUrl URL biçimini doğru üretir', () => {
  const fsMock = createFakeFs();
  const vc = loadTsModule('src/data/videoCache.ts', {
    mocks: {
      'expo-file-system': fsMock.mock,
      'react-native': { Platform: { OS: 'android' } },
    },
  });

  assert.equal(vc.getVideoCdnBaseUrl('https://cdn.forma.test/videos///'), 'https://cdn.forma.test/videos');
  assert.equal(
    vc.getRemoteVideoUrl('push up', 'https://cdn.forma.test/videos/'),
    'https://cdn.forma.test/videos/push%20up-kas.mp4',
  );
});

test('ensureVideoCached atomik .part -> .mp4 taşıması ve eşzamanlı tekilleştirme yapar', async () => {
  let resolveDownload;
  const fsMock = createFakeFs({
    onDownload: () =>
      new Promise((resolve) => {
        resolveDownload = () => resolve(4096);
      }),
  });
  const vc = loadTsModule('src/data/videoCache.ts', {
    mocks: {
      'expo-file-system': fsMock.mock,
      'react-native': { Platform: { OS: 'android' } },
    },
  });

  const p1 = vc.ensureVideoCached('push-up');
  const p2 = vc.ensureVideoCached('push-up');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(fsMock.calls.downloads, 1);
  resolveDownload();
  const [u1, u2] = await Promise.all([p1, p2]);
  assert.equal(u1, u2);
  assert.ok(u1?.endsWith('/push-up-kas.mp4'));
  assert.equal(fsMock.calls.moves, 1);
  assert.equal(vc.getCachedVideoUri('push-up'), u1);
});

test('ensureVideoCached bozuk/küçük dosyada .part dosyasını siler ve null döner', async () => {
  const fsMock = createFakeFs({ defaultSize: 120 });
  const vc = loadTsModule('src/data/videoCache.ts', {
    mocks: {
      'expo-file-system': fsMock.mock,
      'react-native': { Platform: { OS: 'android' } },
    },
  });

  const uri = await vc.ensureVideoCached('plank');
  assert.equal(uri, null);
  assert.equal(vc.getCachedVideoUri('plank'), null);
  assert.equal(fsMock.files.size, 0);
  assert.ok(fsMock.calls.deletes >= 1);
});

test('downloadAllOfflineVideos AbortSignal iptaline uyar', async () => {
  const fsMock = createFakeFs({
    onDownload: async () => {
      await new Promise((r) => setTimeout(r, 5));
      return 4096;
    },
  });
  const vc = loadTsModule('src/data/videoCache.ts', {
    mocks: {
      'expo-file-system': fsMock.mock,
      'react-native': { Platform: { OS: 'android' } },
    },
  });

  const controller = new AbortController();
  controller.abort();
  const res = await vc.downloadAllOfflineVideos({ signal: controller.signal, concurrency: 2 });
  assert.equal(res.aborted, true);
  assert.equal(fsMock.calls.downloads, 0);
});
