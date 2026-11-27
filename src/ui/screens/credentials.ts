/** Registration and sign-in: the same form, with a repeated password when registering. */
import { isWellFormedUsername, validatePassword, validateUsername } from '../../../shared/username';
import { loadAccount } from '../../app/account';
import { ClientError } from '../../net/api';
import { login, register } from '../../net/auth';
import { el, link } from '../dom';
import { PATHS } from '../routes';
import { errorText, STRINGS } from '../strings';
import type { Screen, ScreenContext } from './types';

export const registerScreen: Screen = (root, context) => mountForm(root, context, true);
export const loginScreen: Screen = (root, context) => mountForm(root, context, false);

function field(label: string, attributes: Record<string, string>) {
  const input = el('input', { required: '', ...attributes });
  const error = el('span', { class: 'error', 'aria-live': 'polite' });
  const element = el('label', {}, [label, input, error]);
  return { element, input, error };
}

function mountForm(root: HTMLElement, { store, navigate }: ScreenContext, creating: boolean) {
  const title = creating ? STRINGS.createAccount : STRINGS.signIn;
  const username = field(STRINGS.username, { name: 'username', autocomplete: 'username' });
  const passwordKind = creating ? 'new-password' : 'current-password';
  const password = field(STRINGS.password, { type: 'password', autocomplete: passwordKind });
  const repeat = field(STRINGS.repeatPassword, { type: 'password', autocomplete: passwordKind });
  const formError = el('p', { class: 'error', role: 'alert' });
  const submit = el('button', { type: 'submit', class: 'button primary' }, [title]);

  /** Live rules, only when creating: signing in just reports wrong credentials. */
  const validate = (): boolean => {
    if (!creating) return true;
    const name = username.input.value;
    const pass = password.input.value;
    const refused = isWellFormedUsername(name) ? STRINGS.usernameNotAllowed : STRINGS.usernameHint;
    username.error.textContent = name && validateUsername(name) ? refused : '';
    password.error.textContent = pass && validatePassword(pass) ? STRINGS.passwordHint : '';
    const again = repeat.input.value;
    repeat.error.textContent = again && again !== pass ? STRINGS.passwordMismatch : '';
    return !validateUsername(name) && !validatePassword(pass) && again === pass;
  };

  const form = el('form', { class: 'card', novalidate: '' }, [
    el('h1', {}, [title]),
    username.element,
    password.element,
    ...(creating ? [repeat.element, el('p', { class: 'note' }, [STRINGS.keepPassword])] : []),
    formError,
    submit,
    link(STRINGS.back, PATHS.welcome),
  ]);

  let sending = false;
  const updateSubmit = (): void => {
    submit.disabled = sending || !store.get().browserOnline;
    submit.textContent = sending ? STRINGS.sending : title;
  };

  form.addEventListener('input', () => {
    formError.textContent = '';
    validate();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (submit.disabled || !validate()) return;
    sending = true;
    updateSubmit();
    formError.textContent = '';
    const action = creating ? register : login;
    void action(username.input.value.trim(), password.input.value)
      .then(async () => {
        await loadAccount(store);
        navigate(PATHS.home);
      })
      .catch((error: unknown) => {
        console.error(error);
        const code = error instanceof ClientError ? error.code : 'internal_error';
        const target = code === 'username_taken' ? username.error : formError;
        target.textContent =
          creating && code === 'rate_limited' ? STRINGS.registerLimit : errorText(code);
        sending = false;
        updateSubmit();
      });
  });

  root.append(form);
  username.input.focus();
  updateSubmit();
  const unsubscribe = store.subscribe(updateSubmit);
  return () => void unsubscribe();
}
