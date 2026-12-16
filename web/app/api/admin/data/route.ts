import { cookies } from 'next/headers';
import { api } from '@/convex/_generated/api';
import { adminCookie, adminKey, convex, isAdmin } from '@/lib/server/analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ReleaseAsset {
  name: string;
  download_count: number;
}

/** GitHub's own counts, which also include people who downloaded straight from the releases page. */
async function githubDownloads() {
  try {
    const response = await fetch('https://api.github.com/repos/sholajegede/talk-am/releases?per_page=30', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'talk-am-admin' },
      next: { revalidate: 300 },
    });
    if (!response.ok) return null;
    const releases = (await response.json()) as { tag_name: string; assets: ReleaseAsset[] }[];
    const kind = (name: string) =>
      name.endsWith('.dmg') ? 'mac' : name.endsWith('.exe') || name.endsWith('.msi') ? 'windows' : name.endsWith('.zip') ? 'chrome' : null;
    const totals = { mac: 0, windows: 0, chrome: 0 };
    for (const release of releases) {
      for (const asset of release.assets) {
        const k = kind(asset.name);
        if (k) totals[k] += asset.download_count;
      }
    }
    return totals;
  } catch {
    return null;
  }
}

export async function GET(request: Request): Promise<Response> {
  const store = await cookies();
  if (!isAdmin(store.get(adminCookie.name)?.value)) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const client = convex();
  const key = adminKey();
  if (!client || !key) return Response.json({ error: 'Analytics are not connected. Set the Convex and admin keys.' }, { status: 503 });

  const days = Math.min(Math.max(Number(new URL(request.url).searchParams.get('days')) || 30, 1), 365);
  const [overview, live, sessions, downloads, demos, github] = await Promise.all([
    client.query(api.analytics.overview, { adminKey: key, days }),
    client.query(api.analytics.live, { adminKey: key }),
    client.query(api.analytics.recentSessions, { adminKey: key, limit: 25 }),
    client.query(api.analytics.recentDownloads, { adminKey: key }),
    client.query(api.analytics.recentDemos, { adminKey: key }),
    githubDownloads(),
  ]);
  return Response.json({ overview, live, sessions, downloads, demos, github });
}
