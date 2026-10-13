import { describe, it, expect } from 'vitest';
import { supabase, isSupabaseConfigured } from '../../src/lib/supabase';

describe('Supabase Client Architecture', () => {
  it('instantiates supabase client singleton without crashing', () => {
    expect(supabase).toBeDefined();
    expect(typeof supabase.from).toBe('function');
    expect(typeof supabase.auth.signUp).toBe('function');
  });

  it('correctly reports configuration status based on environment variables', () => {
    expect(typeof isSupabaseConfigured).toBe('boolean');
  });
});
