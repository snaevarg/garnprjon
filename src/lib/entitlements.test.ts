import { describe, it, expect } from 'vitest';
import { entitlements } from './entitlements';

describe('entitlements', () => {
  it('anonymous users have no sync', () => {
    expect(entitlements('anonymous')).toEqual({ maxSyncedPatterns: 0 });
  });
  it('free accounts sync up to 20 patterns', () => {
    expect(entitlements('free')).toEqual({ maxSyncedPatterns: 20 });
  });
  it('paid accounts are unlimited (v4 scaffold)', () => {
    expect(entitlements('paid')).toEqual({ maxSyncedPatterns: null });
  });
});
