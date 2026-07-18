import { supabase } from './client';

export interface SessionInfo {
  userId: string;
  email: string | null;
}

/** Where OAuth/magic-link redirects land — the deployed app (or dev server). */
const redirectTo = () => new URL(import.meta.env.BASE_URL, window.location.origin).href;

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function sendMagicLink(email: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}

export function onSession(cb: (s: SessionInfo | null) => void): () => void {
  if (!supabase) {
    cb(null);
    return () => {};
  }
  const toInfo = (u: { id: string; email?: string } | null | undefined): SessionInfo | null =>
    u ? { userId: u.id, email: u.email ?? null } : null;
  void supabase.auth.getSession().then(({ data }) => cb(toInfo(data.session?.user)));
  const { data } = supabase.auth.onAuthStateChange((_ev, session) => cb(toInfo(session?.user)));
  return () => data.subscription.unsubscribe();
}
