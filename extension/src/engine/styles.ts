import prompts from './prompts';

export type Style = 'casual' | 'polished' | 'technical' | 'plain';

export function styleInstruction(style: Style): string | null {
  return style === 'plain' ? null : prompts.styles[style];
}

const CHAT = [
  'web.whatsapp.com',
  'slack.com',
  'discord.com',
  'telegram.org',
  'messenger.com',
  'instagram.com',
  'teams.microsoft.com',
  'x.com',
  'twitter.com',
];
const WRITING = [
  'mail.google.com',
  'outlook.',
  'docs.google.com',
  'notion.so',
  'notion.site',
  'linear.app',
  'medium.com',
  'substack.com',
  'office.com',
];
const CODE = [
  'github.com',
  'gitlab.com',
  'stackblitz.com',
  'codesandbox.io',
  'replit.com',
  'vercel.com',
  'console.cloud.google.com',
];

/** Picks how to write for the site in front, the way the desktop app picks by app. */
export function styleForSite(hostname: string, pathname = ''): Style {
  const host = hostname.toLowerCase();
  const on = (list: string[]) =>
    list.some((known) => host === known || host.endsWith(`.${known}`) || host.includes(known));
  if (on(CODE)) return 'technical';
  if (on(CHAT) || (host.endsWith('linkedin.com') && pathname.startsWith('/messaging'))) return 'casual';
  if (on(WRITING)) return 'polished';
  return 'plain';
}
