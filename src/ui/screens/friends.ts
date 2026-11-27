/** "Amigos" (Plan 07 §5): my friends and the pending requests. */
import type { FriendDto, FriendRequestDto } from '../../../shared/protocol';
import { confirmDialog } from '../components/modal';
import { actionButton, challengeButton, userRow } from '../components/userRow';
import { button, el, link } from '../dom';
import { socialText } from '../friendsText';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import type { Screen } from './types';

export const friendsScreen: Screen = (root, { store, social }) => {
  let tab: 'friends' | 'requests' = 'friends';
  let releases: (() => void)[] = [];
  let shown = '';
  let closeDialog = (): void => {};

  const releaseRows = (): void => {
    for (const release of releases) release();
    releases = [];
  };

  const friendsTab = button(STRINGS.friends, () => choose('friends'), 'tab');
  const requestsTab = button(STRINGS.requests, () => choose('requests'), 'tab');
  const content = el('div', {});
  root.append(
    el('main', { class: 'card center wide' }, [
      el('h1', {}, [STRINGS.friends]),
      el('div', { class: 'tabs' }, [friendsTab, requestsTab]),
      content,
      link(STRINGS.search, PATHS.search),
      link(STRINGS.home, PATHS.home),
    ]),
  );

  const row = (user: FriendDto, actions: Node[]): HTMLElement => {
    const built = userRow(store, user, actions);
    releases.push(built.release);
    return built.element;
  };

  const friendRow = (friend: FriendDto): HTMLElement => {
    const challenge = challengeButton(store, social, friend.id);
    releases.push(challenge.release);
    const remove = button(
      STRINGS.remove,
      () => {
        closeDialog = confirmDialog(
          root,
          socialText.confirmRemove(friend.username),
          STRINGS.remove,
          () => social.report(social.removeFriend(friend.id)),
        );
      },
      'button small danger',
    );
    return row(friend, [challenge.element, remove]);
  };

  const incomingRow = ({ id, user }: FriendRequestDto): HTMLElement =>
    row(user, [
      actionButton(social, STRINGS.accept, () => social.acceptRequest(id), 'button small primary'),
      actionButton(social, STRINGS.reject, () => social.rejectRequest(id)),
    ]);

  const outgoingRow = ({ id, user }: FriendRequestDto): HTMLElement =>
    row(user, [actionButton(social, STRINGS.cancel, () => social.cancelRequest(id))]);

  const list = (rows: HTMLElement[]): HTMLElement => el('ul', { class: 'users' }, rows);

  const render = (): void => {
    const { friends, requests } = store.get();
    const key = JSON.stringify([tab, friends, requests]);
    // Presence changes often: only the dots and buttons follow it, not the whole list.
    if (key === shown) return;
    shown = key;
    releaseRows();
    const count = requests.incoming.length;
    requestsTab.textContent = count ? `${STRINGS.requests} (${count})` : STRINGS.requests;
    friendsTab.setAttribute('aria-pressed', String(tab === 'friends'));
    requestsTab.setAttribute('aria-pressed', String(tab === 'requests'));

    if (tab === 'friends') {
      content.replaceChildren(
        friends.length
          ? list(friends.map(friendRow))
          : el('p', { class: 'note' }, [STRINGS.noFriends]),
      );
      return;
    }
    const sections: Node[] = [];
    if (requests.incoming.length) {
      sections.push(el('h2', {}, [STRINGS.received]), list(requests.incoming.map(incomingRow)));
    }
    if (requests.outgoing.length) {
      sections.push(el('h2', {}, [STRINGS.sent]), list(requests.outgoing.map(outgoingRow)));
    }
    if (!sections.length) sections.push(el('p', { class: 'note' }, [STRINGS.noRequests]));
    content.replaceChildren(...sections);
  };

  function choose(next: typeof tab): void {
    tab = next;
    render();
  }

  render();
  const unsubscribe = store.subscribe(render);
  // A rejected request is not announced: look again on every visit.
  void social.reload();

  return () => {
    closeDialog();
    unsubscribe();
    releaseRows();
  };
};
