export type Action = 'dictate' | 'command' | 'read';

export interface Shortcut {
  action: Action;
  keys: string[];
  matches(event: KeyboardEvent): boolean;
}

function shortcut(
  action: Action,
  keys: string[],
  code: string,
  mods: { alt?: boolean; shift?: boolean; ctrl?: boolean },
): Shortcut {
  return {
    action,
    keys,
    matches: (e) =>
      e.code === code &&
      e.altKey === !!mods.alt &&
      e.shiftKey === !!mods.shift &&
      e.ctrlKey === !!mods.ctrl &&
      !e.metaKey,
  };
}

/** The same shortcuts as the desktop app. */
export function shortcutsFor(mac: boolean): Shortcut[] {
  return mac
    ? [
        shortcut('dictate', ['Option', 'Space'], 'Space', { alt: true }),
        shortcut('command', ['Option', 'Shift', 'Space'], 'Space', { alt: true, shift: true }),
        shortcut('read', ['Option', 'Shift', 'R'], 'KeyR', { alt: true, shift: true }),
      ]
    : [
        shortcut('dictate', ['Ctrl', 'Shift', 'Space'], 'Space', { ctrl: true, shift: true }),
        shortcut('command', ['Ctrl', 'Alt', 'Space'], 'Space', { ctrl: true, alt: true }),
        shortcut('read', ['Ctrl', 'Alt', 'R'], 'KeyR', { ctrl: true, alt: true }),
      ];
}

export function isMac(): boolean {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform;
  return /mac/i.test(platform);
}
