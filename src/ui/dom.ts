/** Small DOM helpers. Text always goes through textContent, never innerHTML. */

type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  children: readonly Child[] = [],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

export function link(text: string, href: string, className = 'button'): HTMLAnchorElement {
  return el('a', { href, class: className }, [text]);
}

export function button(text: string, onClick: () => void, className = 'button'): HTMLButtonElement {
  const element = el('button', { type: 'button', class: className }, [text]);
  element.addEventListener('click', onClick);
  return element;
}
