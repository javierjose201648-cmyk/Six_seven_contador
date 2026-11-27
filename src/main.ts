import './ui/styles.css';
import { loadAccount } from './app/account';
import { startOnline } from './app/online';
import { createStore, initialState } from './app/store';
import { mountConnectionBanner } from './ui/components/connectionBanner';
import { startRouter } from './ui/router';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app element');

const store = createStore(initialState(navigator.onLine));
mountConnectionBanner(document.body, store);
startOnline(store);
startRouter(root, store);
void loadAccount(store);
