import { createClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL || '';
const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

export const ADMIN_EMAIL = 'bestarigraduation@gmail.com';

export const supabaseConfig: SupabaseConfig = {
  url: supabaseUrl,
  anonKey: supabaseAnonKey,
  isConfigured: Boolean(supabaseUrl && supabaseAnonKey)
};

export const supabase = supabaseConfig.isConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  : null;

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

export const DB_PHASE_INFO = {
  phase: 'Phase 2 - Live Supabase PostgreSQL Engine',
  isLiveDatabaseConnected: supabaseConfig.isConfigured,
  environmentNotice: supabaseConfig.isConfigured
    ? 'Terkoneksi ke Supabase PostgreSQL instance'
    : 'Mode Preview Foundation (Storage Lokal Aktif & Siap Sambung Supabase)'
};