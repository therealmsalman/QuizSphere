import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/database.types';

/**
 * QuizSphere Supabase Client Module
 *
 * Reads client credentials from environment variables:
 * - VITE_SUPABASE_URL: The unique HTTPS REST/GraphQL/Auth endpoint for the Supabase project
 * - VITE_SUPABASE_PUBLISHABLE_KEY (or legacy alias VITE_SUPABASE_ANON_KEY): Client-safe publishable API key
 */

const envUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const envKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

// Determine missing configuration parameters
export const missingConfigVars: string[] = [];
if (!envUrl || envUrl.includes('your-project') || envUrl.includes('placeholder')) {
  missingConfigVars.push('VITE_SUPABASE_URL');
}
if (!envKey || envKey.includes('placeholder-key')) {
  missingConfigVars.push('VITE_SUPABASE_PUBLISHABLE_KEY');
}

export const isSupabaseConfigured = missingConfigVars.length === 0;

export interface SupabaseConfigStatus {
  isConfigured: boolean;
  projectUrl: string | null;
  hasPublishableKey: boolean;
  missingVariables: string[];
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  return {
    isConfigured: isSupabaseConfigured,
    projectUrl: isSupabaseConfigured ? envUrl : null,
    hasPublishableKey: Boolean(envKey && !missingConfigVars.includes('VITE_SUPABASE_PUBLISHABLE_KEY')),
    missingVariables: [...missingConfigVars],
  };
}

// Log status on application initialization
if (isSupabaseConfigured) {
  try {
    const parsed = new URL(envUrl);
    console.info(`[QuizSphere] Connected to Supabase host: ${parsed.host}`);
  } catch {
    console.info(`[QuizSphere] Connected to Supabase: ${envUrl}`);
  }
} else if (import.meta.env.DEV) {
  console.warn(
    '[QuizSphere] ⚠️ Supabase credentials not detected.\n' +
    `Missing environment variable(s): ${missingConfigVars.join(', ')}.\n` +
    'To connect your live Supabase project:\n' +
    '  1. Open your Supabase Dashboard: https://supabase.com/dashboard\n' +
    '  2. Navigate to: Project Settings -> API\n' +
    '  3. Copy "Project URL" into VITE_SUPABASE_URL in .env.local\n' +
    '  4. Copy "anon public" or "Publishable API Key" into VITE_SUPABASE_PUBLISHABLE_KEY in .env.local'
  );
}

// Typed Supabase Client instance
export const supabase: SupabaseClient<Database> = isSupabaseConfigured
  ? createClient<Database>(envUrl, envKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : createClient<Database>(
      'https://placeholder-project.supabase.co',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder-key',
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }
    );

/**
 * Diagnostic utility to verify live database connectivity and latency.
 */
export async function checkSupabaseConnection(): Promise<{
  connected: boolean;
  latencyMs?: number;
  error?: string;
}> {
  if (!isSupabaseConfigured) {
    return {
      connected: false,
      error: `Missing configuration: ${missingConfigVars.join(', ')}`,
    };
  }

  const startTime = Date.now();
  try {
    const { error } = await supabase.from('platform_settings').select('key').limit(1);
    if (error) {
      return {
        connected: false,
        latencyMs: Date.now() - startTime,
        error: error.message,
      };
    }
    return {
      connected: true,
      latencyMs: Date.now() - startTime,
    };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : 'Connection failed',
    };
  }
}
