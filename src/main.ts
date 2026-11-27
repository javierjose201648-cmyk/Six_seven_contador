import './ui/styles.css';
import { loadAccount, refreshAccount } from './app/account';
import { releaseDevices } from './app/cameraService';
import { createNotices } from './app/notices';
import { startOnline } from './app/online';
import { createSocial } from './app/social';
import { createStore, initialState } from './app/store';
import { api } from './net/api';
import { serverNow } from './net/clock';
import { mountConnectionBanner } from './ui/components/connectionBanner';
import { mountInviteModal } from './ui/components/inviteModal';
import { mountToasts } from './ui/components/toast';
import { startRouter } from './ui/router';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app element');

const store = createStore(initialState(navigator.onLine));
const notices = createNotices();
const toast = mountToasts(document.body);
const social = createSocial({
  store,
  notices,
  api,
  toast,
  now: serverNow,
  refreshAccount: () => refreshAccount(store),
});
mountConnectionBanner(document.body, store);
mountInviteModal(document.body, root, store, social);
startOnline(store, notices);
// Signing out turns the camera off.
let signedIn = false;
store.subscribe(({ user }) => {
  if (signedIn && !user) releaseDevices();
  signedIn = user !== null;
});
startRouter(root, store, notices, social);
void loadAccount(store);
