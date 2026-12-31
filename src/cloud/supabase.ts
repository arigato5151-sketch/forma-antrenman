import { createClient } from '@supabase/supabase-js';

import { cloudAuthStorage } from '@/cloud/storage';

const DEFAULT_SUPABASE_URL = 'https://lvrlpftfiwpbcunkgnad.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Ja8Q8NfcFSbxO4MZ60JshQ_F7zBKu0y';

export const SUPABASE_URL = (
  process.env.EXPO_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL
).trim();

export const SUPABASE_PUBLISHABLE_KEY = (
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY
).trim();

export function isCloudConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: cloudAuthStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
