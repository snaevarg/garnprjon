import type { Library, ProgressMap } from './types';

/** First-run data: an empty library. v3.5 removed the pre-installed demo
 * patterns; the empty-state UI guides new users to the wizard instead.
 * (The old demo content lives on as a test fixture in fixtures.ts.) */
export function seed(): { library: Library; progress: ProgressMap } {
  return { library: { patterns: [], activePatternId: null }, progress: {} };
}
