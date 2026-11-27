/** "Buscar" (Plan 07 §4): users whose name starts with what is typed. */
import type { SearchResultDto } from '../../../shared/protocol';
import { SEARCH_DEBOUNCE_MS, SEARCH_MIN_CHARS } from '../../config';
import { api, ClientError } from '../../net/api';
import { actionButton, challengeButton, userRow } from '../components/userRow';
import { el, link } from '../dom';
import { standingWith } from '../friendsText';
import { PATHS } from '../routes';
import { errorText, STRINGS } from '../strings';
import type { Screen } from './types';
import { USERNAME_MAX, USERNAME_PATTERN } from '../../../shared/username';

export const searchScreen: Screen = (root, { store, social }) => {
  const input = el('input', {
    type: 'search',
    maxlength: String(USERNAME_MAX),
    autocomplete: 'off',
    'aria-label': STRINGS.username,
    placeholder: STRINGS.username,
  });
  const status = el('p', { class: 'note', 'aria-live': 'polite' }, [STRINGS.searchHint]);
  const results = el('ul', { class: 'users' });
  root.append(
    el('main', { class: 'card center wide' }, [
      el('h1', {}, [STRINGS.search]),
      input,
      status,
      results,
      link(STRINGS.friends, PATHS.friends),
      link(STRINGS.home, PATHS.home),
    ]),
  );

  let found: SearchResultDto[] = [];
  let releases: (() => void)[] = [];
  let shown = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** Answers to older searches are ignored. */
  let latest = 0;
  let left = false;

  const releaseRows = (): void => {
    for (const release of releases) release();
    releases = [];
  };

  const actionsFor = (user: SearchResultDto): Node[] => {
    const { friends, requests } = store.get();
    const { relation, requestId } = standingWith(user.id, friends, requests);
    switch (relation) {
      case 'friends': {
        const challenge = challengeButton(store, social, user.id);
        releases.push(challenge.release);
        return [el('span', { class: 'note' }, [STRINGS.isFriend]), challenge.element];
      }
      case 'incoming':
        return [
          actionButton(
            social,
            STRINGS.accept,
            () => social.acceptRequest(requestId!),
            'button small primary',
          ),
          actionButton(social, STRINGS.reject, () => social.rejectRequest(requestId!)),
        ];
      case 'outgoing':
        return [
          el('span', { class: 'note' }, [STRINGS.requestSent]),
          actionButton(social, STRINGS.cancel, () => social.cancelRequest(requestId!)),
        ];
      default:
        return [
          actionButton(
            social,
            STRINGS.add,
            () => social.sendRequest(user.username),
            'button small primary',
          ),
        ];
    }
  };

  /** What each row offers follows the store, so a request accepted meanwhile shows at once. */
  const render = (): void => {
    const { friends, requests } = store.get();
    const key = JSON.stringify([found, friends, requests]);
    if (key === shown) return;
    shown = key;
    releaseRows();
    results.replaceChildren(
      ...found.map((user) => {
        const row = userRow(store, user, actionsFor(user));
        releases.push(row.release);
        return row.element;
      }),
    );
  };

  const search = async (query: string): Promise<void> => {
    const mine = ++latest;
    status.textContent = STRINGS.loading;
    try {
      const { users } = await api.searchUsers(query);
      // The lists must be at least as fresh as the results.
      await social.reload();
      if (left || mine !== latest) return;
      found = users;
      status.textContent = users.length ? '' : STRINGS.nobody;
      render();
    } catch (error) {
      if (left || mine !== latest) return;
      console.warn(error);
      status.textContent = errorText(error instanceof ClientError ? error.code : 'internal_error');
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length >= SEARCH_MIN_CHARS && USERNAME_PATTERN.test(query)) {
      timer = setTimeout(() => void search(query), SEARCH_DEBOUNCE_MS);
      return;
    }
    latest++;
    found = [];
    status.textContent = query.length < SEARCH_MIN_CHARS ? STRINGS.searchHint : STRINGS.nobody;
    render();
  });

  input.focus();
  const unsubscribe = store.subscribe(render);

  return () => {
    left = true;
    clearTimeout(timer);
    unsubscribe();
    releaseRows();
  };
};
