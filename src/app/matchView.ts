/** Answers about a match may arrive out of order: keeps the most advanced picture. Pure. */
import type { MatchStatus } from '../../shared/matchMachine';
import type { MatchDto } from '../../shared/protocol';

const STAGE: Record<MatchStatus, number> = {
  waiting_ready: 0,
  countdown: 1,
  playing: 2,
  collecting: 3,
  finished: 4,
  cancelled: 4,
};

export function mergeMatch(current: MatchDto | null, next: MatchDto): MatchDto {
  if (!current) return next;
  const behind = STAGE[next.status] < STAGE[current.status];
  // The final answer is the official one as it comes.
  if (!behind && STAGE[next.status] === STAGE.finished) return next;
  const latest = behind ? current : next;
  return {
    ...latest,
    you: {
      ready: current.you.ready || next.you.ready,
      score: Math.max(current.you.score, next.you.score),
      seq: Math.max(current.you.seq, next.you.seq),
      final: current.you.final || next.you.final,
      left: current.you.left || next.you.left,
    },
    opponent: {
      ...latest.opponent,
      ready: current.opponent.ready || next.opponent.ready,
      score: Math.max(current.opponent.score, next.opponent.score),
      leftAt: latest.opponent.leftAt ?? current.opponent.leftAt ?? next.opponent.leftAt,
    },
  };
}
