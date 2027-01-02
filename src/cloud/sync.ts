import type { SQLiteDatabase } from 'expo-sqlite';

import type { GeminiHistoryTurn, GeminiResponseFormat } from '@/ai/gemini';
import { captureWorkspaceSnapshot, type WorkspaceSnapshot } from '@/auth/backup';
import { supabase } from '@/cloud/supabase';
import { deleteAppSetting, setAppSetting } from '@/db/database';
import { applyWorkspaceSnapshot } from '@/db/provider';

export const CLOUD_LAST_SYNCED_KEY = 'cloud.last_synced_at';
export const PRIVACY_POLICY_URL =
  'https://arigato5151-sketch.github.io/forma-antrenman/privacy.html';
export const ACCOUNT_DELETION_URL =
  'https://arigato5151-sketch.github.io/forma-antrenman/account-deletion.html';

export type CloudAiQuota = {
  chatUsed: number;
  chatLimit: number;
  programUsed: number;
  programLimit: number;
};

export type SyncResult = {
  syncedAt: string;
  pushed: number;
  pulled: number;
};

export type RemoteWorkspaceRows = {
  programs: { id: string; name: string; created_at: string }[];
  days: { id: string; program_id: string; name: string; position: number }[];
  programExercises: {
    id: string;
    day_id: string;
    exercise_id: string;
    sets: number;
    reps: number;
    rest_seconds: number;
    position: number;
    duration_seconds: number | null;
  }[];
  sessions: { id: string; day_id: string; started_at: string; completed_at: string | null }[];
  slots: {
    session_id: string;
    program_exercise_id: string;
    set_number: number;
    kind: 'normal' | 'warmup' | 'drop';
    extra: number;
    revision: number;
    timer_started: number | null;
    measured_seconds: number | null;
  }[];
  sets: {
    id: string;
    session_id: string;
    program_exercise_id: string;
    set_number: number;
    weight: number;
    reps: number;
    duration_seconds: number | null;
    completed_at: string;
  }[];
  notes: { exercise_id: string; body: string; revision: number }[];
  favorites: { exercise_id: string }[];
};

export function buildRemoteSnapshotFromRows(rows: RemoteWorkspaceRows): WorkspaceSnapshot {
  return {
    version: 1,
    favorites: rows.favorites.map((item) => item.exercise_id),
    notes: rows.notes.map((item) => ({
      exerciseId: item.exercise_id,
      body: item.body,
      revision: item.revision,
    })),
    programs: rows.programs.map((item) => ({
      id: item.id,
      name: item.name,
      createdAt: item.created_at,
    })),
    days: rows.days.map((item) => ({
      id: item.id,
      programId: item.program_id,
      name: item.name,
      position: item.position,
    })),
    programExercises: rows.programExercises.map((item) => ({
      id: item.id,
      dayId: item.day_id,
      exerciseId: item.exercise_id,
      sets: item.sets,
      reps: item.reps,
      restSeconds: item.rest_seconds,
      position: item.position,
      durationSeconds: item.duration_seconds,
    })),
    sessions: rows.sessions.map((item) => ({
      id: item.id,
      dayId: item.day_id,
      startedAt: item.started_at,
      completedAt: item.completed_at,
    })),
    slots: rows.slots.map((item) => ({
      sessionId: item.session_id,
      programExerciseId: item.program_exercise_id,
      setNumber: item.set_number,
      kind: item.kind,
      extra: item.extra,
      revision: item.revision,
      timerStarted: item.timer_started,
      measuredSeconds: item.measured_seconds,
    })),
    sets: rows.sets.map((item) => ({
      id: item.id,
      sessionId: item.session_id,
      programExerciseId: item.program_exercise_id,
      setNumber: item.set_number,
      weight: item.weight,
      reps: item.reps,
      durationSeconds: item.duration_seconds,
      completedAt: item.completed_at,
    })),
    settings: [],
  };
}

function normalizeQuota(raw: unknown): CloudAiQuota | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.chat_used !== 'number' || typeof obj.chat_limit !== 'number') return null;
  return {
    chatUsed: obj.chat_used,
    chatLimit: obj.chat_limit,
    programUsed: typeof obj.program_used === 'number' ? obj.program_used : 0,
    programLimit: typeof obj.program_limit === 'number' ? obj.program_limit : 3,
  };
}

export async function syncWorkspaceWithCloud(db: SQLiteDatabase, userId: string): Promise<SyncResult> {
  const local = await captureWorkspaceSnapshot(db);
  const now = new Date().toISOString();
  let pushed = 0;

  if (local.programs.length > 0) {
    const { error } = await supabase.from('training_programs').upsert(
      local.programs.map((p) => ({
        user_id: userId,
        id: p.id,
        name: p.name,
        created_at: p.createdAt,
        updated_at: now,
      })),
      { onConflict: 'user_id,id' },
    );
    if (error) throw new Error(`Programlar eşitlenemedi: ${error.message}`);
    pushed += local.programs.length;
  }

  if (local.days.length > 0) {
    const { error } = await supabase.from('training_days').upsert(
      local.days.map((d) => ({
        user_id: userId,
        id: d.id,
        program_id: d.programId,
        name: d.name,
        position: d.position,
        updated_at: now,
      })),
      { onConflict: 'user_id,id' },
    );
    if (error) throw new Error(`Program günleri eşitlenemedi: ${error.message}`);
    pushed += local.days.length;
  }

  if (local.programExercises.length > 0) {
    const { error } = await supabase.from('program_exercises').upsert(
      local.programExercises.map((pe) => ({
        user_id: userId,
        id: pe.id,
        day_id: pe.dayId,
        exercise_id: pe.exerciseId,
        sets: pe.sets,
        reps: pe.reps,
        rest_seconds: pe.restSeconds,
        position: pe.position,
        duration_seconds: pe.durationSeconds,
        updated_at: now,
      })),
      { onConflict: 'user_id,id' },
    );
    if (error) throw new Error(`Program hareketleri eşitlenemedi: ${error.message}`);
    pushed += local.programExercises.length;
  }

  if (local.sessions.length > 0) {
    const { error } = await supabase.from('workout_sessions').upsert(
      local.sessions.map((s) => ({
        user_id: userId,
        id: s.id,
        day_id: s.dayId,
        started_at: s.startedAt,
        completed_at: s.completedAt,
        updated_at: now,
      })),
      { onConflict: 'user_id,id' },
    );
    if (error) throw new Error(`Antrenman oturumları eşitlenemedi: ${error.message}`);
    pushed += local.sessions.length;
  }

  if (local.slots.length > 0) {
    const { error } = await supabase.from('workout_slots').upsert(
      local.slots.map((slot) => ({
        user_id: userId,
        session_id: slot.sessionId,
        program_exercise_id: slot.programExerciseId,
        set_number: slot.setNumber,
        kind: slot.kind,
        extra: slot.extra,
        revision: slot.revision,
        timer_started: slot.timerStarted,
        measured_seconds: slot.measuredSeconds,
      })),
      { onConflict: 'user_id,session_id,program_exercise_id,set_number' },
    );
    if (error) throw new Error(`Set slotları eşitlenemedi: ${error.message}`);
    pushed += local.slots.length;
  }

  if (local.sets.length > 0) {
    const { error } = await supabase.from('workout_sets').upsert(
      local.sets.map((s) => ({
        user_id: userId,
        id: s.id,
        session_id: s.sessionId,
        program_exercise_id: s.programExerciseId,
        set_number: s.setNumber,
        weight: s.weight,
        reps: s.reps,
        duration_seconds: s.durationSeconds,
        completed_at: s.completedAt,
      })),
      { onConflict: 'user_id,id' },
    );
    if (error) throw new Error(`Set kayıtları eşitlenemedi: ${error.message}`);
    pushed += local.sets.length;
  }

  if (local.notes.length > 0) {
    const { error } = await supabase.from('exercise_notes').upsert(
      local.notes.map((n) => ({
        user_id: userId,
        exercise_id: n.exerciseId,
        body: n.body,
        revision: n.revision,
        updated_at: now,
      })),
      { onConflict: 'user_id,exercise_id' },
    );
    if (error) throw new Error(`Notlar eşitlenemedi: ${error.message}`);
    pushed += local.notes.length;
  }

  if (local.favorites.length > 0) {
    const { error } = await supabase.from('exercise_favorites').upsert(
      local.favorites.map((exerciseId) => ({
        user_id: userId,
        exercise_id: exerciseId,
      })),
      { onConflict: 'user_id,exercise_id' },
    );
    if (error) throw new Error(`Favoriler eşitlenemedi: ${error.message}`);
    pushed += local.favorites.length;
  }

  const [programsRes, daysRes, peRes, sessionsRes, slotsRes, setsRes, notesRes, favsRes] =
    await Promise.all([
      supabase.from('training_programs').select('id, name, created_at').eq('user_id', userId).is('archived_at', null),
      supabase.from('training_days').select('id, program_id, name, position').eq('user_id', userId).is('archived_at', null),
      supabase.from('program_exercises').select('id, day_id, exercise_id, sets, reps, rest_seconds, position, duration_seconds').eq('user_id', userId).is('archived_at', null),
      supabase.from('workout_sessions').select('id, day_id, started_at, completed_at').eq('user_id', userId),
      supabase.from('workout_slots').select('session_id, program_exercise_id, set_number, kind, extra, revision, timer_started, measured_seconds').eq('user_id', userId),
      supabase.from('workout_sets').select('id, session_id, program_exercise_id, set_number, weight, reps, duration_seconds, completed_at').eq('user_id', userId),
      supabase.from('exercise_notes').select('exercise_id, body, revision').eq('user_id', userId),
      supabase.from('exercise_favorites').select('exercise_id').eq('user_id', userId),
    ]);

  const remoteSnapshot = buildRemoteSnapshotFromRows({
    programs: programsRes.data ?? [],
    days: daysRes.data ?? [],
    programExercises: peRes.data ?? [],
    sessions: sessionsRes.data ?? [],
    slots: slotsRes.data ?? [],
    sets: setsRes.data ?? [],
    notes: notesRes.data ?? [],
    favorites: favsRes.data ?? [],
  });

  await applyWorkspaceSnapshot(db, remoteSnapshot, 'merge');
  await setAppSetting(db, CLOUD_LAST_SYNCED_KEY, now);

  const pulled =
    remoteSnapshot.programs.length +
    remoteSnapshot.sessions.length +
    remoteSnapshot.sets.length +
    remoteSnapshot.notes.length +
    remoteSnapshot.favorites.length;

  return { syncedAt: now, pushed, pulled };
}

export async function fetchCloudAiQuota(): Promise<CloudAiQuota | null> {
  const { data, error } = await supabase.functions.invoke('ai-coach', {
    body: { action: 'quota' },
  });
  if (error || !data) return null;
  return normalizeQuota((data as { quota?: unknown }).quota);
}

export async function callCloudAiCoach(request: {
  mode: 'chat' | 'program';
  input: string;
  history?: GeminiHistoryTurn[];
  systemInstruction?: string;
  responseFormat?: GeminiResponseFormat;
  model?: string;
}): Promise<{ text: string; model: string; quota: CloudAiQuota | null }> {
  const { data, error } = await supabase.functions.invoke('ai-coach', {
    body: request,
  });

  if (error) {
    let message = error.message || 'Bulut AI Koç yanıt veremedi.';
    try {
      const errCtx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
      if (errCtx && typeof errCtx.json === 'function') {
        const parsed = await errCtx.json();
        if (parsed?.error) message = parsed.error;
      }
    } catch {
      // Varsayılan hata mesajını koru.
    }
    throw new Error(message);
  }

  const payload = (data ?? {}) as { text?: string; model?: string; error?: string; quota?: unknown };
  if (payload.error) {
    throw new Error(payload.error);
  }
  if (!payload.text) {
    throw new Error('Bulut AI Koç boş yanıt döndürdü.');
  }

  return {
    text: payload.text,
    model: payload.model ?? 'gemini-2.5-flash-lite',
    quota: normalizeQuota(payload.quota),
  };
}

export async function deleteCloudAccount(db: SQLiteDatabase): Promise<void> {
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: { confirm: 'DELETE' },
  });

  if (error) {
    let message = error.message || 'Bulut hesabı silinemedi.';
    try {
      const errCtx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
      if (errCtx && typeof errCtx.json === 'function') {
        const parsed = await errCtx.json();
        if (parsed?.error) message = parsed.error;
      }
    } catch {
      // Varsayılan hata mesajını koru.
    }
    throw new Error(message);
  }

  const payload = (data ?? {}) as { deleted?: boolean; error?: string };
  if (payload.error || !payload.deleted) {
    throw new Error(payload.error || 'Bulut hesabı silinemedi. Lütfen tekrar dene.');
  }

  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  await deleteAppSetting(db, CLOUD_LAST_SYNCED_KEY).catch(() => {});
}
