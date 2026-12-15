import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';

const out = 'dist';
await rm(out, { recursive: true, force: true });
await cp('static', out, { recursive: true });

const shared = {
  bundle: true,
  target: 'chrome116',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  logLevel: 'info',
};

await build({
  ...shared,
  entryPoints: { background: 'src/background.ts', offscreen: 'src/offscreen.ts', options: 'src/options.ts' },
  outdir: out,
  format: 'esm',
  loader: { '.woff2': 'file', '.woff': 'file' },
  assetNames: 'fonts/[name]',
});

// Content scripts are classic scripts, so this one is bundled on its own.
await build({ ...shared, entryPoints: { content: 'src/content.ts' }, outdir: out, format: 'iife' });
