export type ShortcutAction =
  | 'new'
  | 'open'
  | 'save'
  | 'saveAs'
  | 'saveAll'
  | 'close'
  | 'find'
  | 'replace'
  | 'pastePlain'
  | 'findNext'
  | 'findPrevious'
  | 'toggleBookmark'
  | 'nextBookmark'
  | 'prevBookmark'
  | 'gotoLine'
  | 'quickOpen'
  | 'commandPalette'
  | 'toggleSidebar'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset';

export interface ShortcutInput {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** Traduce una combinación de teclas en una acción de la aplicación. */
export function resolveShortcut(input: ShortcutInput): ShortcutAction | null {
  if (!(input.ctrlKey || input.metaKey)) {
    const plainKey = input.key.toLowerCase();
    if (plainKey === 'f2' && !input.altKey) {
      return input.shiftKey ? 'prevBookmark' : 'nextBookmark';
    }
    if (plainKey === 'f3' && !input.altKey) {
      return input.shiftKey ? 'findPrevious' : 'findNext';
    }
    return null;
  }
  const key = input.key.toLowerCase();
  if (key === 'n' && !input.shiftKey && !input.altKey) {
    return 'new';
  }
  if (key === 'o' && !input.shiftKey && !input.altKey) {
    return 'open';
  }
  if (key === 's') {
    if (input.shiftKey && !input.altKey) {
      return 'saveAs';
    }
    if (input.altKey && !input.shiftKey) {
      return 'saveAll';
    }
    if (!input.shiftKey && !input.altKey) {
      return 'save';
    }
    return null;
  }
  if (key === 'w' && !input.shiftKey && !input.altKey) {
    return 'close';
  }
  if (key === 'f' && !input.shiftKey && !input.altKey) {
    return 'find';
  }
  if (key === 'h' && !input.shiftKey && !input.altKey) {
    return 'replace';
  }
  if (key === 'f2' && !input.shiftKey && !input.altKey) {
    return 'toggleBookmark';
  }
  if (key === 'g' && !input.shiftKey && !input.altKey) {
    return 'gotoLine';
  }
  if (key === 'p') {
    if (input.shiftKey && !input.altKey) {
      return 'commandPalette';
    }
    if (!input.shiftKey && !input.altKey) {
      return 'quickOpen';
    }
    return null;
  }
  if (key === 'b' && !input.shiftKey && !input.altKey) {
    return 'toggleSidebar';
  }
  if (key === 'v' && input.shiftKey && !input.altKey) {
    return 'pastePlain';
  }
  if (!input.altKey) {
    if (key === '=' || key === '+') {
      return 'zoomIn';
    }
    if (key === '-' || key === '_') {
      return 'zoomOut';
    }
    if (key === '0' && !input.shiftKey) {
      return 'zoomReset';
    }
  }
  return null;
}
