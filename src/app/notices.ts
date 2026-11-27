/** Hands the API's notices to whoever is on screen. */
import type { UserNotice } from '../../shared/protocol';

type Listener = (notice: UserNotice) => void;

export function createNotices() {
  const listeners = new Set<Listener>();
  return {
    emit(notice: UserNotice): void {
      for (const listener of [...listeners]) listener(notice);
    },
    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export type Notices = ReturnType<typeof createNotices>;
