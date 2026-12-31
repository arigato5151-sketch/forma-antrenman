import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
export const mobileRoot = path.resolve(import.meta.dirname, '..', '..');

function resolveModuleFile(baseDir, specifier) {
  let candidate;
  if (specifier.startsWith('@/')) {
    candidate = path.join(mobileRoot, 'src', specifier.slice(2));
  } else if (specifier.startsWith('.')) {
    candidate = path.resolve(baseDir, specifier);
  } else {
    return null;
  }
  for (const ext of ['', '.ts', '.tsx', '.js', '.json']) {
    const full = candidate + ext;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      return full;
    }
  }
  return null;
}

export function createTsLoader(options = {}) {
  const cache = new Map();
  const extraMocks = options.mocks ?? {};
  const globals = options.globals ?? {};
  const defaultMocks = {
    'expo-crypto': {
      getRandomValues: (arr) => globalThis.crypto.getRandomValues(arr),
    },
    'expo-secure-store': {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    },
    'react-native': {
      Platform: { OS: 'ios' },
    },
  };

  function load(filePathOrRel) {
    const fullPath = path.isAbsolute(filePathOrRel)
      ? filePathOrRel
      : path.join(mobileRoot, filePathOrRel);
    if (cache.has(fullPath)) {
      return cache.get(fullPath).exports;
    }
    if (fullPath.endsWith('.json')) {
      const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      cache.set(fullPath, { exports: data });
      return data;
    }
    const source = fs.readFileSync(fullPath, 'utf8');
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: fullPath,
    });
    const mod = { exports: {} };
    cache.set(fullPath, mod);
    const dir = path.dirname(fullPath);

    const localRequire = (specifier) => {
      if (Object.prototype.hasOwnProperty.call(extraMocks, specifier)) {
        return extraMocks[specifier];
      }
      if (Object.prototype.hasOwnProperty.call(defaultMocks, specifier)) {
        return defaultMocks[specifier];
      }
      const resolved = resolveModuleFile(dir, specifier);
      if (resolved) {
        return load(resolved);
      }
      return require(specifier);
    };

    const context = vm.createContext({
      module: mod,
      exports: mod.exports,
      require: localRequire,
      console,
      Date,
      Math,
      JSON,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Set,
      Map,
      RegExp,
      Promise,
      Uint8Array,
      Uint32Array,
      DataView,
      TextEncoder,
      Error,
      setTimeout,
      clearTimeout,
      AbortController,
      crypto: globalThis.crypto,
      fetch: globalThis.fetch,
      ...globals,
    });
    new vm.Script(transpiled.outputText, { filename: fullPath }).runInContext(context);
    return mod.exports;
  }

  return load;
}

export function loadTsModule(relPath, options = {}) {
  return createTsLoader(options)(relPath);
}
