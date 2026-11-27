import type { Notices } from '../../app/notices';
import type { Social } from '../../app/social';
import type { Store } from '../../app/store';

export interface ScreenContext {
  store: Store;
  notices: Notices;
  social: Social;
  navigate(hash: string): void;
}

/** Fills `root` and returns what releases it when the visitor leaves. */
export type Screen = (root: HTMLElement, context: ScreenContext) => void | (() => void);
