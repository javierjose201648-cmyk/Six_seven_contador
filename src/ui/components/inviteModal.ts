/**
 * Battle invitations over any online screen (Plan 07 §9): the latest one received, the ones behind
 * it and the one I sent, each with its 30 s bar. Covers the screen until answered.
 */
import type { InviteDto } from '../../../shared/protocol';
import type { Social } from '../../app/social';
import type { Store } from '../../app/store';
import { INVITE_TICK_MS, INVITE_TTL_MS } from '../../config';
import { serverNow } from '../../net/clock';
import { button, el } from '../dom';
import { invitesOnScreen, socialText } from '../friendsText';
import { parseRoute, PATHS } from '../routes';
import { STRINGS } from '../strings';

/** Accepting goes through the camera check first, if it was not done in this visit. */
export function acceptInvite(store: Store, social: Social, inviteId: string): void {
  if (store.get().cameraChecked) social.report(social.accept(inviteId));
  else location.hash = PATHS.cameraThenAccept(inviteId);
}

export function mountInviteModal(
  parent: HTMLElement,
  screen: HTMLElement,
  store: Store,
  social: Social,
): void {
  const card = el('div', { class: 'card center', role: 'dialog', 'aria-modal': 'true' });
  const backdrop = el('div', { class: 'backdrop' }, [card]);
  backdrop.hidden = true;
  parent.append(backdrop);

  let shown = '';
  let bars: { fill: HTMLElement; expiresAt: number }[] = [];

  const drawBars = (): void => {
    const now = serverNow();
    for (const { fill, expiresAt } of bars) {
      const left = Math.max(0, Math.min(1, (expiresAt - now) / INVITE_TTL_MS));
      fill.style.width = `${left * 100}%`;
    }
  };

  const bar = (invite: InviteDto): HTMLElement => {
    const fill = el('div');
    bars.push({ fill, expiresAt: invite.expiresAt });
    return el('div', { class: 'timebar', 'aria-hidden': 'true' }, [fill]);
  };

  const answers = (invite: InviteDto): HTMLElement =>
    el('div', { class: 'actions' }, [
      button(STRINGS.accept, () => acceptInvite(store, social, invite.id), 'button primary'),
      button(STRINGS.reject, () => social.report(social.decline(invite.id))),
    ]);

  const render = (): void => {
    const route = parseRoute(location.hash);
    const { invites, activeMatchId, user } = store.get();
    const { incoming, outgoing } = invitesOnScreen(route, invites, activeMatchId !== null);
    const visible = user !== null && (incoming.length > 0 || outgoing !== null);
    // The same invitations: leave the buttons where they are.
    const key = visible ? [...incoming, outgoing].map((i) => i?.id ?? '').join() : '';
    if (key === shown) return;
    shown = key;
    bars = [];
    backdrop.hidden = !visible;
    screen.inert = visible;
    card.replaceChildren();
    if (!visible) return;

    const [latest, ...others] = incoming;
    if (latest) {
      card.append(
        el('h2', {}, [socialText.challenges(latest.from.username)]),
        bar(latest),
        answers(latest),
        ...others.map((invite) =>
          el('div', { class: 'pending-invite' }, [
            el('p', {}, [socialText.challenges(invite.from.username)]),
            answers(invite),
          ]),
        ),
      );
    }
    if (outgoing) {
      card.append(
        el('h2', {}, [socialText.waiting(outgoing.to.username)]),
        bar(outgoing),
        button(STRINGS.cancel, () => social.report(social.cancelInvite())),
      );
    }
    drawBars();
    card.querySelector('button')?.focus();
  };

  store.subscribe(render);
  window.addEventListener('hashchange', render);
  setInterval(drawBars, INVITE_TICK_MS);
  render();
}
