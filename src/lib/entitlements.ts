// src/lib/entitlements.ts — THE client-side tier definition. Mirrors
// public.pattern_limit() in supabase/migrations/0001_init.sql. v4 (payments)
// edits only these two places.
export type Tier = 'anonymous' | 'free' | 'paid';

export interface Entitlements {
  /** Max patterns stored server-side. null = unlimited. 0 = no sync at all. */
  maxSyncedPatterns: number | null;
}

export function entitlements(tier: Tier): Entitlements {
  switch (tier) {
    case 'anonymous':
      return { maxSyncedPatterns: 0 };
    case 'free':
      return { maxSyncedPatterns: 20 };
    case 'paid':
      return { maxSyncedPatterns: null };
  }
}
