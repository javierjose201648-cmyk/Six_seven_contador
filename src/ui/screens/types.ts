import type { Notices } from '../../app/notices';
import type { Store } from '../../app/store';

export interface ScreenContext {
  store: Store;
  notices: Notices;
  navigate(hash: string): void;
}

/** Fills `root` and returns what releases it when the visitor leaves. */
export type Screen = (root: HTMLElement, context: ScreenContext) => void | (() => void);
