import { refreshAccount } from '../../app/account';
import { startBattle } from '../../app/battleController';
import { leaveWarning } from '../battleText';
import { confirmDialog } from '../components/modal';
import { button, el } from '../dom';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import type { Screen } from './types';

export function battleScreen(matchId: string): Screen {
  return (root, { store, notices }) => {
    const canvas = el('canvas', { id: 'stage', width: '1280', height: '720' });
    let closeDialog = (): void => {};

    const leaveButton = button(
      STRINGS.leave,
      () => {
        const { playing, count } = battle.situation();
        closeDialog = confirmDialog(root, leaveWarning(playing, count), STRINGS.leave, () =>
          battle.leave(),
        );
      },
      'button overlay',
    );
    root.append(canvas, leaveButton);

    const battle = startBattle(canvas, {
      matchId,
      store,
      notices,
      onWaiting(message) {
        closeDialog();
        root.replaceChildren(el('main', { class: 'card center' }, [el('p', {}, [message])]));
      },
      onOver() {
        closeDialog();
        store.set({ activeMatchId: null });
        void refreshAccount(store);
        // Replace: going back must not return to a finished battle.
        location.replace(PATHS.result(matchId));
      },
      onGone() {
        store.set({ activeMatchId: null });
        location.replace(PATHS.home);
      },
    });

    return () => {
      closeDialog();
      battle.release();
    };
  };
}
