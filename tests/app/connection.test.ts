import { describe, expect, it } from 'vitest';
import { connectionNotice } from '../../src/app/connection';
import { createStore, initialState } from '../../src/app/store';

describe('connectionNotice', () => {
  it('stays quiet while signed out, connecting the first time or connected', () => {
    for (const realtime of ['off', 'connecting', 'connected'] as const) {
      expect(connectionNotice(true, realtime)).toBeNull();
    }
  });

  it('warns without network or with the channels down', () => {
    expect(connectionNotice(false, 'off')).toBe('offline');
    expect(connectionNotice(false, 'connected')).toBe('offline');
    expect(connectionNotice(true, 'lost')).toBe('offline');
  });

  it('says another tab took over, even without network', () => {
    expect(connectionNotice(false, 'replaced')).toBe('replaced');
  });
});

describe('store', () => {
  it('changes only what it is given and tells its listeners', () => {
    const store = createStore(initialState(true));
    const seen: string[] = [];
    const unsubscribe = store.subscribe(({ status }) => seen.push(status));
    store.set({ status: 'ready' });
    unsubscribe();
    store.set({ status: 'error' });
    expect(seen).toEqual(['ready']);
    expect(store.get().browserOnline).toBe(true);
  });
});
