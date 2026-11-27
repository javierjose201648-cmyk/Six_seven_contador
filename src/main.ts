import './ui/styles.css';
import { loadAccount } from './app/account';
import { createStore } from './app/store';
import { startRouter } from './ui/router';

const root = document.querySelector<HTMLElement>('#app');
if (!root) throw new Error('Missing #app element');

const store = createStore({ status: 'loading', user: null });
startRouter(root, store);
void loadAccount(store);
