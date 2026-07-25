import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** null when the build has no Supabase config — the app then runs anonymous-only. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const authAvailable = supabase !== null;
