/** Texts of the battle and its result that depend on what happened. Pure. */
import type { EndReason } from '../../shared/matchMachine';
import type { MatchDto } from '../../shared/protocol';
import type { Outcome } from '../../shared/matchResult';

/** `0:60` → `0:00` (Plan 07). */
export function formatTimer(msLeft: number): string {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  return `0:${String(seconds).padStart(2, '0')}`;
}

/** Time spent waiting for a rival: `0:07`, `2:30`. */
export function formatWait(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Under the "opponent left" notice. */
export function frozenHint(myCount: number, frozenScore: number): string {
  return myCount > frozenScore ? '¡Vas ganando!' : `Supera sus ${frozenScore} para ganar`;
}

export const OUTCOME_TITLES: Record<Outcome, string> = {
  win: '¡Ganaste!',
  loss: 'Perdiste',
  draw: '¡Empate!',
};

const CANCEL_TEXTS: Partial<Record<EndReason, string>> = {
  ready_timeout: 'Alguien no estuvo listo a tiempo.',
  cancelled_before_start: 'Alguien salió antes de empezar.',
  both_left: 'Los dos abandonaron.',
};

export function cancelText(reason: EndReason | null): string {
  return `${(reason && CANCEL_TEXTS[reason]) ?? ''} No cuenta para nadie.`.trim();
}

/** One line about who left, or null if nobody did. */
export function abandonText(match: MatchDto): string | null {
  const { opponent, you, startsAt } = match;
  if (you.left) return 'Abandonaste la partida.';
  if (opponent.leftAt === null || startsAt === null) return null;
  const seconds = Math.max(0, Math.round((opponent.leftAt - startsAt) / 1000));
  return `${opponent.username} abandonó a los ${seconds} s`;
}

export function leaveWarning(playing: boolean, myCount: number): string {
  return playing
    ? `Si sales ahora, tu conteo se queda en ${myCount} y tu rival sigue jugando.`
    : 'Si sales ahora, la partida se cancela.';
}

export function abandonedMessage(pressedLeave: boolean, count: number): string {
  const cause = pressedLeave
    ? 'Abandonaste la partida.'
    : 'Perdiste la conexión por más de 10 s.';
  return `${cause} Tu conteo quedó en ${count}. Esperando el resultado…`;
}
