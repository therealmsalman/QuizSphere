import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Environment variable resolution with fallback checks
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  supabaseUrl.trim() !== '' &&
  supabaseAnonKey.trim() !== '' &&
  !supabaseUrl.includes('your-project')
);

// Graceful client instantiation: creates a valid client if configured,
// or a dormant stub client with warning diagnostics to avoid crashing in mock/dev mode.
export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createClient('https://mock-placeholder.supabase.co', 'mock-anon-key');

if (!isSupabaseConfigured && import.meta.env.DEV) {
  console.info(
    'ℹ️ [QuizSphere] Supabase is not configured yet. Operating in local mock fallback mode. ' +
    'Provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file to connect live backend.'
  );
}
