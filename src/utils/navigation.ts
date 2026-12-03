/** Evento disparado depois que a navegação leva o usuário ao destino (topo ou seção). */
export const navigationEvent = 'portfolio:navigate';

export type NavigationDetail = { pathname: string; hash: string };

/** Avisa os componentes da página que o usuário acabou de chegar a um destino. */
export function announceNavigation(detail: NavigationDetail) {
  window.dispatchEvent(new CustomEvent(navigationEvent, { detail }));
}
