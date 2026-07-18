import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tier } from '../entitlements';

export async function fetchTier(client: SupabaseClient, userId: string): Promise<Tier> {
  const { data } = await client.from('profiles').select('tier').eq('user_id', userId).single();
  return data?.tier === 'paid' ? 'paid' : 'free';
}

export async function deleteAccount(client: SupabaseClient): Promise<void> {
  const { error } = await client.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
}
