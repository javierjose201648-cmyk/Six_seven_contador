import { el } from '../dom';
import { STRINGS } from '../strings';

/** Ganadas · Perdidas · Empates. */
export function recordList(wins: number, losses: number, draws: number): HTMLElement {
  const item = (label: string, value: number) =>
    el('div', {}, [el('strong', {}, [String(value)]), el('span', {}, [label])]);
  return el('div', { class: 'record' }, [
    item(STRINGS.wins, wins),
    item(STRINGS.losses, losses),
    item(STRINGS.draws, draws),
  ]);
}
