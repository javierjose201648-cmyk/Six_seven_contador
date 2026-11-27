import { isOver } from '../../../shared/matchMachine';
import type { MatchDto } from '../../../shared/protocol';
import { api, ClientError } from '../../net/api';
import { abandonText, cancelText, OUTCOME_TITLES } from '../battleText';
import { challengeButton } from '../components/userRow';
import { el, link } from '../dom';
import { PATHS } from '../routes';
import { errorText, STRINGS } from '../strings';
import { recordList } from './record';
import type { Screen } from './types';

function resultContent(match: MatchDto): Node[] {
  if (match.result === null) {
    return [el('h1', {}, [STRINGS.cancelled]), el('p', {}, [cancelText(match.endReason)])];
  }
  const { wins, losses, draws } = match.stats;
  const abandoned = abandonText(match);
  const record = recordList(wins, losses, draws);
  // The one that just got +1.
  record.children[{ win: 0, loss: 1, draw: 2 }[match.result]]?.classList.add('gained');
  return [
    el('h1', { class: `outcome ${match.result}` }, [OUTCOME_TITLES[match.result]]),
    el('p', { class: 'score' }, [`${match.you.score} – ${match.opponent.score}`]),
    el('p', { class: 'note' }, [`${STRINGS.against} ${match.opponent.username}`]),
    ...(abandoned ? [el('p', {}, [abandoned])] : []),
    record,
  ];
}

export function resultsScreen(matchId: string): Screen {
  return (root, { store, social }) => {
    let left = false;
    let releaseRematch = (): void => {};
    const content = el('div', {}, [el('p', {}, [STRINGS.loading])]);
    const again = link(STRINGS.anotherRandom, PATHS.queue, 'button primary');
    root.append(
      el('main', { class: 'card center' }, [content, again, link(STRINGS.home, PATHS.home)]),
    );

    const offerRematch = (opponentId: string): void => {
      const challenge = challengeButton(store, social, opponentId);
      challenge.element.textContent = STRINGS.rematch;
      challenge.element.className = 'button primary';
      // Only while we are still friends.
      const show = (): void => {
        challenge.element.hidden = !store.get().friends.some((f) => f.id === opponentId);
      };
      show();
      const unsubscribe = store.subscribe(show);
      again.className = 'button';
      again.before(challenge.element);
      releaseRematch = () => {
        unsubscribe();
        challenge.release();
      };
    };

    void api
      .match(matchId)
      .then((match) => {
        if (left) return;
        // Still going: the battle is where it is watched.
        if (!isOver(match.status)) location.replace(PATHS.battle(matchId));
        else {
          content.replaceChildren(...resultContent(match));
          const { id } = match.opponent;
          if (match.mode === 'friend' && id !== null) offerRematch(id);
        }
      })
      .catch((error: unknown) => {
        if (left) return;
        console.error(error);
        const code = error instanceof ClientError ? error.code : 'internal_error';
        content.replaceChildren(el('p', { class: 'error' }, [errorText(code)]));
      });

    return () => {
      left = true;
      releaseRematch();
    };
  };
}
