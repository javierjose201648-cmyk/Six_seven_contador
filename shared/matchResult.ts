/** Who wins and what it adds to each record (Plan 04, D22, D23). Pure. */

export type MatchResult = 'player1' | 'player2' | 'draw';
export type Outcome = 'win' | 'loss' | 'draw';
export type PlayerIndex = 0 | 1;

export interface FinalStanding {
  score: number;
  /** Left during the match: the score is frozen and this player can never win (D23). */
  left: boolean;
}

/** Not meant for two players who both left: that match is cancelled. */
export function decideResult(first: FinalStanding, second: FinalStanding): MatchResult {
  if (first.score > second.score && !first.left) return 'player1';
  if (second.score > first.score && !second.left) return 'player2';
  return 'draw';
}

export function outcomeFor(result: MatchResult, player: PlayerIndex): Outcome {
  if (result === 'draw') return 'draw';
  return (result === 'player1') === (player === 0) ? 'win' : 'loss';
}

export function recordChange(outcome: Outcome): { wins: number; losses: number; draws: number } {
  return {
    wins: outcome === 'win' ? 1 : 0,
    losses: outcome === 'loss' ? 1 : 0,
    draws: outcome === 'draw' ? 1 : 0,
  };
}
