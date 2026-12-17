/** One place for the facts the page, previews and crawler files repeat. */
export const SITE = {
  url: process.env.NEXT_PUBLIC_SITE_URL ?? 'https://talk-am.sholajegede.com',
  name: 'Talk Am',
  title: 'Talk Am: voice typing that understands Pidgin, Yorùbá, Hausa and Igbo',
  description:
    'Speak in your language and get it written properly. Free voice typing for messages, journals, stories and lesson notes in English, Pidgin, Yorùbá, Hausa and Igbo, even mixed in one sentence.',
  repo: 'https://github.com/sholajegede/talk-am',
  author: {
    name: 'Shola Jegede',
    url: 'https://sholajegede.com',
    sameAs: ['https://github.com/sholajegede', 'https://x.com/wani_shola', 'https://www.linkedin.com/in/sholajegede'],
  },
} as const;
