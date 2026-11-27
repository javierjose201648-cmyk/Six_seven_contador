import { signOut } from '../../app/account';
import { presenceDot } from '../components/presenceDot';
import { challengeButton, userRow } from '../components/userRow';
import { button, el, link } from '../dom';
import { PATHS } from '../routes';
import { STRINGS } from '../strings';
import { recordList } from './record';
import type { Screen } from './types';

export const homeScreen: Screen = (root, { store, social, navigate }) => {
  const { user } = store.get();
  if (!user) return;
  let record = recordList(user.wins, user.losses, user.draws);
  const dot = presenceDot(store, user.id);
  const profile = link(STRINGS.myProfile, PATHS.profile(user.username));
  const battle = link(STRINGS.randomBattle, PATHS.queue, 'button primary big');
  const friends = link(STRINGS.friends, PATHS.friends);
  const badge = el('span', { class: 'badge' });
  friends.append(badge);
  const search = link(STRINGS.search, PATHS.search);
  const online = el('div', {});
  root.append(
    el('main', { class: 'card center' }, [
      el('h1', {}, [user.username]),
      dot.element,
      record,
      battle,
      online,
      friends,
      search,
      link(STRINGS.practice, PATHS.practice, 'button'),
      link(STRINGS.cameraCheck, PATHS.camera),
      profile,
      button(STRINGS.signOut, () => {
        void signOut(store).then(() => navigate(PATHS.welcome));
      }),
    ]),
  );

  let releases: (() => void)[] = [];
  let listed = '';
  const releaseRows = (): void => {
    for (const release of releases) release();
    releases = [];
  };

  const renderOnline = (): void => {
    const { friends: mine, onlineUsers } = store.get();
    const around = mine.filter((friend) => onlineUsers.has(friend.id));
    const key = JSON.stringify(around);
    if (key === listed) return;
    listed = key;
    releaseRows();
    const rows = around.map((friend) => {
      const challenge = challengeButton(store, social, friend.id);
      const row = userRow(store, friend, [challenge.element]);
      releases.push(challenge.release, row.release);
      return row.element;
    });
    online.replaceChildren(
      el('h2', {}, [STRINGS.friendsOnline]),
      rows.length
        ? el('ul', { class: 'users' }, rows)
        : el('p', { class: 'note' }, [STRINGS.nobodyOnline]),
    );
  };

  let shown = user;
  const update = (): void => {
    const { user: now, browserOnline, requests } = store.get();
    // These need the network; a link without href cannot be followed.
    for (const [element, path] of [
      [profile, PATHS.profile(user.username)],
      [battle, PATHS.queue],
      [friends, PATHS.friends],
      [search, PATHS.search],
    ] as const) {
      if (browserOnline) element.setAttribute('href', path);
      else element.removeAttribute('href');
      element.setAttribute('aria-disabled', String(!browserOnline));
    }
    const pending = requests.incoming.length;
    badge.textContent = pending ? String(pending) : '';
    renderOnline();
    if (!now || now === shown) return;
    shown = now;
    const next = recordList(now.wins, now.losses, now.draws);
    record.replaceWith(next);
    record = next;
  };
  update();
  const unsubscribe = store.subscribe(update);
  void social.reload();

  return () => {
    unsubscribe();
    releaseRows();
    dot.release();
  };
};
