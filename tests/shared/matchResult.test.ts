import { describe, expect, it } from 'vitest';
import { decideResult, outcomeFor, recordChange } from '../../shared/matchResult';

const stayed = (score: number) => ({ score, left: false });
const left = (score: number) => ({ score, left: true });

describe('decideResult', () => {
  it('gives the match to the higher count; equal counts are a draw', () => {
    expect(decideResult(stayed(16), stayed(15))).toBe('player1');
    expect(decideResult(stayed(3), stayed(9))).toBe('player2');
    expect(decideResult(stayed(15), stayed(15))).toBe('draw');
  });

  it('never lets who left win (D23)', () => {
    expect(decideResult(left(12), stayed(13))).toBe('player2');
    expect(decideResult(left(12), stayed(12))).toBe('draw');
    expect(decideResult(left(12), stayed(9))).toBe('draw');
    expect(decideResult(stayed(9), left(12))).toBe('draw');
    expect(decideResult(stayed(13), left(12))).toBe('player1');
  });
});

describe('records', () => {
  it('adds one result to each player', () => {
    expect([outcomeFor('player1', 0), outcomeFor('player1', 1)]).toEqual(['win', 'loss']);
    expect([outcomeFor('player2', 0), outcomeFor('player2', 1)]).toEqual(['loss', 'win']);
    expect(outcomeFor('draw', 1)).toBe('draw');
    expect(recordChange('draw')).toEqual({ wins: 0, losses: 0, draws: 1 });
    expect(recordChange('win')).toEqual({ wins: 1, losses: 0, draws: 0 });
  });
});
