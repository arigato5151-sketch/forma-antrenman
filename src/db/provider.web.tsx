import { applyWorkspaceSnapshotToTx, type ApplySnapshotMode, type WorkspaceSnapshot } from '../auth/backup';
import type { Draft } from '../data/planner';
import { saveGeneratedProgramToTx, type GeneratedProgramInput } from './database';
import { insertDraft } from './insertDraft';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

type Props = {
  databaseName: string;
  onInit: (db: SQLiteDatabase) => Promise<void>;
  children: ReactNode;
  useSuspense?: boolean;
};
type Method = 'getAllAsync' | 'getFirstAsync' | 'runAsync' | 'saveDraft' | 'saveGeneratedProgram' | 'applyWorkspaceSnapshot';
type Request = { method: Method; args: unknown[]; id: string };
// Lazy routes and already mounted providers must use the same context after Fast Refresh.
// The lock and channel also live until page unload, so reuse their owner across module reloads.
// Changes to the connection protocol itself require a full page reload.
type Runtime = {
  Context: ReturnType<typeof createContext<SQLiteDatabase | null>>;
  shared?: ReturnType<typeof connect>;
};
const scope = globalThis as typeof globalThis & { __formaSQLiteRuntime?: Runtime };
const runtime: Runtime = scope.__formaSQLiteRuntime ??= { Context: createContext<SQLiteDatabase | null>(null) };
const { Context } = runtime;

// Expo's OPFS pool is exclusive for the whole origin. Only the lock holder opens it.
// Keep the connection alive for the document lifetime, including React remounts.
function connect({ databaseName, onInit }: Props) {
  const channel = new BroadcastChannel('forma:sqlite:v1');
  let local: SQLiteDatabase | undefined;
  let status = 'loading';
  const listeners = new Set<(state: string) => void>();
  const pending = new Map<string, { request: Request; resolve: (result: unknown) => void; reject: (error: Error) => void; timerId: ReturnType<typeof setTimeout> }>();
  let lastHeartbeatAt = Date.now();
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  function update(state: string) {
    status = state;
    listeners.forEach(fn => fn(state));
  }
  function finish(id: string, result: unknown, error?: string) {
    const item = pending.get(id);
    if (!item) return;
    clearTimeout(item.timerId);
    pending.delete(id);
    if (error) item.reject(new Error(error));
    else item.resolve(result);
  }
  function send(request: Request) {
    if (local) {
      void execute(request, true);
    } else {
      if (Date.now() - lastHeartbeatAt > 12000) {
        channel.postMessage({ type: 'hello' });
      }
      channel.postMessage({ type: 'query', request });
    }
  }
  // Keep other tabs' reads and writes outside the entire draft transaction.
  let queue = Promise.resolve();
  function execute(request: Request, own: boolean) {
    const run = () => perform(request, own);
    queue = queue.then(run, run);
  }
  async function perform({ method, args, id }: Request, own: boolean) {
    if (!local || !['getAllAsync', 'getFirstAsync', 'runAsync', 'saveDraft', 'saveGeneratedProgram', 'applyWorkspaceSnapshot'].includes(method)) return;
    let result, error;
    try {
      if (method === 'saveDraft') {
        const connection = local;
        await connection.withTransactionAsync(() => insertDraft(connection, args[0] as Draft));
      } else if (method === 'saveGeneratedProgram') {
        const connection = local;
        await connection.withTransactionAsync(async () => {
          result = await saveGeneratedProgramToTx(connection, args[0] as GeneratedProgramInput);
        });
      } else if (method === 'applyWorkspaceSnapshot') {
        const connection = local;
        await connection.withTransactionAsync(() =>
          applyWorkspaceSnapshotToTx(connection, args[0] as WorkspaceSnapshot, (args[1] as ApplySnapshotMode | undefined) ?? 'replace'),
        );
      } else {
        result = await Reflect.apply(local[method], local, args);
      }
      if (method === 'runAsync') {
        const { changes, lastInsertRowId } = result as { changes: number; lastInsertRowId: number };
        result = { changes, lastInsertRowId };
      }
    } catch (e) {
      error = String(e);
    }
    if (own) finish(id, result, error);
    else channel.postMessage({ type: 'reply', id, result, error });
  }
  const call = (method: Method) => (...args: unknown[]) => new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const request = { method, args, id };
    const timerId = setTimeout(() => finish(id, null, 'Veritabanı yanıt vermedi. Sayfayı yenileyin.'), 30000);
    pending.set(id, { request, resolve, reject, timerId });
    send(request);
  });
  const db = {
    saveDraft: call('saveDraft'),
    saveGeneratedProgram: call('saveGeneratedProgram'),
    applyWorkspaceSnapshot: call('applyWorkspaceSnapshot'),
    getAllAsync: call('getAllAsync'), getFirstAsync: call('getFirstAsync'), runAsync: call('runAsync'),
  } as unknown as SQLiteDatabase;
  function ready() {
    if (status === 'ready') {
      // A new owner took over. Never replay a write with an unknown outcome.
      for (const { request } of pending.values()) {
        if (request.method === 'getAllAsync' || request.method === 'getFirstAsync') send(request);
      }
    }
    update('ready');
  }
  channel.onmessage = ({ data }) => {
    if (data.type === 'hello' && local) channel.postMessage({ type: 'available' });
    if (data.type === 'available') {
      lastHeartbeatAt = Date.now();
      if (status !== 'ready') update('ready');
    }
    if (data.type === 'heartbeat') {
      lastHeartbeatAt = typeof data.ts === 'number' ? data.ts : Date.now();
      if (status !== 'ready') update('ready');
    }
    if (data.type === 'owner') {
      lastHeartbeatAt = Date.now();
      ready();
    }
    if (data.type === 'query' && local) void execute(data.request, false);
    if (data.type === 'reply') finish(data.id, data.result, data.error);
  };
  channel.postMessage({ type: 'hello' });
  void navigator.locks.request('forma:sqlite', async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const connection = await openDatabaseAsync(databaseName);
        await onInit(connection);
        local = connection;
        break;
      } catch (e) {
        if (!/AccessHandle|Access Handle|Writable stream|NoModificationAllowed/i.test(String(e))) throw e;
        if (attempt >= 2) update('locked');
        await new Promise(resolve => setTimeout(resolve, attempt < 2 ? 250 : 2000));
      }
    }
    ready();
    lastHeartbeatAt = Date.now();
    channel.postMessage({ type: 'owner' });
    heartbeatTimer = setInterval(() => {
      channel.postMessage({ type: 'heartbeat', ts: Date.now() });
    }, 4000);
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        if (heartbeatTimer !== null) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
      }, { once: true });
    }
    // The browser releases the lock automatically when this document closes.
    await new Promise<void>(() => {});
  }).catch(() => update('error'));
  return { db, subscribe(fn: (state: string) => void) {
    listeners.add(fn);
    fn(status);
    return () => { listeners.delete(fn); };
  } };
}

export function SQLiteProvider(props: Props) {
  const [status, setStatus] = useState('loading');
  useEffect(() => {
    runtime.shared ??= connect(props);
    return runtime.shared.subscribe(setStatus);
  }, [props]);
  const { shared } = runtime;
  if (!shared || status !== 'ready') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}>
        {status !== 'error' && <ActivityIndicator />}
        <Text>{status === 'locked'
          ? 'Eski FORMA sekmelerini yenileyin. Bağlantı otomatik olarak kurulacak.'
          : status === 'error' ? 'Veritabanı açılamadı. Sayfayı yenileyin.'
          : 'Egzersiz kütüphanesi hazırlanıyor'}</Text>
      </View>
    );
  }
  return <Context.Provider value={shared.db}>{props.children}</Context.Provider>;
}

export function useSQLiteContext() {
  const db = useContext(Context);
  if (!db) throw new Error('Veritabanı bağlantısı hazır değil.');
  return db;
}

export function saveDraft(db: SQLiteDatabase, draft: Draft) {
  return (db as SQLiteDatabase & { saveDraft: (draft: Draft) => Promise<void> }).saveDraft(draft);
}

export function saveGeneratedProgram(db: SQLiteDatabase, input: GeneratedProgramInput): Promise<string> {
  return (db as SQLiteDatabase & { saveGeneratedProgram: (input: GeneratedProgramInput) => Promise<string> }).saveGeneratedProgram(input);
}

export function applyWorkspaceSnapshot(
  db: SQLiteDatabase,
  snapshot: WorkspaceSnapshot,
  mode: ApplySnapshotMode = 'replace',
) {
  return (
    db as SQLiteDatabase & {
      applyWorkspaceSnapshot: (snapshot: WorkspaceSnapshot, mode?: ApplySnapshotMode) => Promise<void>;
    }
  ).applyWorkspaceSnapshot(snapshot, mode);
}
