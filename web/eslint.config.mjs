import next from 'eslint-config-next';

const config = [
  ...next,
  { ignores: ['.next/', 'next-env.d.ts', 'convex/_generated/'] },
  // /download/* are route handlers that count the download and redirect, so they need a full page load, not <Link>.
  { rules: { '@next/next/no-html-link-for-pages': 'off' } },
];

export default config;
