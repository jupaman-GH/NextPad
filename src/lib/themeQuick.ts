import type { Theme } from '../themes/theme';

/** Tema opuesto para el interruptor rápido claro/oscuro de la barra de estado. */
export function quickToggleTheme(theme: Theme, systemDark: boolean): string {
  const dark = theme.base === 'dark' || (theme.base === 'system' && systemDark);
  return dark ? 'light' : 'dark';
}
