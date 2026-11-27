import { deleteAccount } from '../../app/account';
import { api, ClientError } from '../../net/api';
import { confirmDialog } from '../components/modal';
import { presenceDot } from '../components/presenceDot';
import { button, el, link } from '../dom';
import { PATHS } from '../routes';
import { dateText, errorText, STRINGS, winRateText } from '../strings';
import { recordList } from './record';
import type { Screen } from './types';

export function profileScreen(username: string): Screen {
  return (root, { store, social, navigate }) => {
    let left = false;
    let releaseDot = (): void => {};
    let closeDialog = (): void => {};
    const content = el('div', {}, [el('p', {}, [STRINGS.loading])]);
    root.append(
      el('main', { class: 'card center' }, [
        el('h1', {}, [STRINGS.profile]),
        content,
        link(STRINGS.home, PATHS.home),
      ]),
    );

    const erase = (): void => {
      remove.disabled = true;
      const done = deleteAccount(store).then(() => navigate(PATHS.welcome));
      social.report(done.finally(() => (remove.disabled = false)));
    };
    const remove = button(
      STRINGS.deleteAccount,
      () => {
        const { confirmDeleteAccount, deleteAccount: confirmText } = STRINGS;
        closeDialog = confirmDialog(root, confirmDeleteAccount, confirmText, erase);
      },
      'button small danger',
    );

    const load = (): void => {
      void api
        .profile(username)
        .then((profile) => {
          if (left) return;
          const { wins, losses, draws } = profile;
          releaseDot();
          const dot = presenceDot(store, profile.id);
          releaseDot = () => void dot.release();
          content.replaceChildren(
            el('h2', {}, [profile.username]),
            dot.element,
            el('p', { class: 'note' }, [`${STRINGS.since} ${dateText(profile.createdAt)}`]),
            recordList(wins, losses, draws),
            el('p', {}, [`${STRINGS.winRate}: ${winRateText(wins, losses, draws)}`]),
            // Only on my own profile.
            ...(profile.id === store.get().user?.id
              ? [el('div', { class: 'actions' }, [remove])]
              : []),
          );
        })
        .catch((error: unknown) => {
          if (left) return;
          console.error(error);
          const code = error instanceof ClientError ? error.code : 'internal_error';
          content.replaceChildren(el('p', { class: 'error' }, [errorText(code)]));
        });
    };
    load();

    // Again after catching up from a lost connection.
    let synced = store.get().syncCount;
    const unsubscribe = store.subscribe(({ syncCount }) => {
      if (syncCount === synced) return;
      synced = syncCount;
      load();
    });

    return () => {
      left = true;
      closeDialog();
      releaseDot();
      unsubscribe();
    };
  };
}
