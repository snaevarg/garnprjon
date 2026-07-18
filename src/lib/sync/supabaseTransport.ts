import type { SupabaseClient } from '@supabase/supabase-js';
import type { Pattern } from '../model/types';
import type { RemoteMeta, RemotePattern, SyncTransport } from './types';

interface Row {
  id: string;
  data: Pattern;
  progress: string[];
  meta: RemoteMeta;
  updated_at: string;
  deleted_at: string | null;
}

/** Maps snake_case server rows to the camelCase wire format. RLS scopes every
 * query to the signed-in user automatically; the explicit user_id filters are
 * belt-and-braces. */
export function supabaseTransport(client: SupabaseClient, userId: string): SyncTransport {
  return {
    async pull(since) {
      let q = client.from('patterns').select('id, data, progress, meta, updated_at, deleted_at');
      if (since !== null) q = q.gt('updated_at', since);
      const { data, error } = await q;
      if (error) throw error;
      return (data as Row[]).map((r) => ({
        id: r.id,
        data: r.data,
        progress: r.progress,
        meta: r.meta,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
      }));
    },
    async push(row) {
      const { error } = await client.from('patterns').upsert({
        user_id: userId,
        id: row.id,
        data: row.data,
        progress: row.progress,
        meta: row.meta,
        updated_at: row.updatedAt,
        deleted_at: null,
      });
      if (error) {
        if (error.message.includes('pattern_limit_exceeded')) return 'limit';
        throw error;
      }
      return 'ok';
    },
    async remove(id, deletedAt) {
      // Also bumps updated_at so other devices pull the tombstone.
      const { error } = await client
        .from('patterns')
        .update({ deleted_at: deletedAt, updated_at: deletedAt })
        .eq('user_id', userId)
        .eq('id', id);
      if (error) throw error;
    },
  };
}
