const RELEASES = 'https://github.com/sholajegede/talk-am/releases/latest/download';

/** What the site's download buttons point at. Each goes through /download/<platform> so it can be counted. */
export const DOWNLOADS = {
  mac: `${RELEASES}/Talk-Am-mac.dmg`,
  windows: `${RELEASES}/Talk-Am-windows-setup.exe`,
  chrome: `${RELEASES}/talk-am-chrome.zip`,
} as const;

export type Platform = keyof typeof DOWNLOADS;

export const isPlatform = (value: string): value is Platform => value in DOWNLOADS;
