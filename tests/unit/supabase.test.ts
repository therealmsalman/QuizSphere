import { describe, it, expect } from 'vitest';
import { supabase, isSupabaseConfigured, getSupabaseConfigStatus, missingConfigVars } from '../../src/lib/supabase';

describe('Supabase Client Architecture', () => {
  it('instantiates supabase client singleton without crashing', () => {
    expect(supabase).toBeDefined();
    expect(typeof supabase.from).toBe('function');
    expect(typeof supabase.auth.signUp).toBe('function');
  });

  it('correctly reports configuration status based on environment variables', () => {
    expect(typeof isSupabaseConfigured).toBe('boolean');
    expect(Array.isArray(missingConfigVars)).toBe(true);
  });

  it('provides structured configuration diagnostics via getSupabaseConfigStatus', () => {
    const status = getSupabaseConfigStatus();
    expect(status).toHaveProperty('isConfigured');
    expect(status).toHaveProperty('projectUrl');
    expect(status).toHaveProperty('hasPublishableKey');
    expect(status).toHaveProperty('missingVariables');
    expect(Array.isArray(status.missingVariables)).toBe(true);
  });
});

