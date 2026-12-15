const MAC_SYMBOLS: Record<string, string> = {
  Alt: '⌥',
  Option: '⌥',
  Shift: '⇧',
  Ctrl: '⌃',
  Control: '⌃',
  Super: '⌘',
  Cmd: '⌘',
  Command: '⌘',
  CmdOrCtrl: '⌘',
};

/** Splits "Alt+Shift+Space" into the keys to draw, with Mac symbols on a Mac. */
export function keycaps(shortcut: string, platform: string): string[] {
  return shortcut
    .split('+')
    .filter(Boolean)
    .map((key) => (platform === 'macos' ? (MAC_SYMBOLS[key] ?? key) : key === 'Super' ? 'Win' : key));
}

const CODE_NAMES: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
};

/**
 * Turns a key press into a shortcut string the app can register, such as "Alt+Shift+Space".
 * Returns null until a non-modifier key is pressed along with at least one modifier.
 */
export function shortcutFrom(event: KeyboardEvent): string | null {
  const modifiers = [
    event.ctrlKey && 'Ctrl',
    event.altKey && 'Alt',
    event.shiftKey && 'Shift',
    event.metaKey && 'Super',
  ].filter(Boolean) as string[];
  let key: string | undefined;
  if (/^Key[A-Z]$/.test(event.code)) key = event.code.slice(3);
  else if (/^Digit\d$/.test(event.code)) key = event.code.slice(5);
  else if (/^F\d{1,2}$/.test(event.code)) key = event.code;
  else key = CODE_NAMES[event.code];
  if (!key || modifiers.length === 0) return null;
  return [...modifiers, key].join('+');
}
