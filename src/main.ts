import './ui/styles.css';
import { loadAccount } from './app/account';
import { releaseDevices } from './app/cameraService';
import { createNotices } from './app/notices';
import { startOnline } from './app/online';
import { createStore, initialState } from './app/store';
import { mountConnectionBanner } from './ui/components/connectionBanner';
import { startRouter } from './ui/router';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app element');

const store = createStore(initialState(navigator.onLine));
const notices = createNotices();
mountConnectionBanner(document.body, store);
startOnline(store, notices);
// Signing out turns the camera off.
let signedIn = false;
store.subscribe(({ user }) => {
  if (signedIn && !user) releaseDevices();
  signedIn = user !== null;
});
startRouter(root, store, notices);
void loadAccount(store);
