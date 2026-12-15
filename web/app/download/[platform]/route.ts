import { api } from '@/convex/_generated/api';
import { DOWNLOADS, isPlatform } from '@/lib/downloads';
import { convex, geo, ingestSecret, isBot, parseUserAgent } from '@/lib/server/analytics';

export const runtime = 'nodejs';

/** Counts the download, then sends the person to the file on GitHub. Counting never holds up the download. */
export async function GET(request: Request, { params }: { params: Promise<{ platform: string }> }): Promise<Response> {
  const { platform } = await params;
  if (!isPlatform(platform)) return new Response('Not found', { status: 404 });

  const client = convex();
  const secret = ingestSecret();
  const ua = request.headers.get('user-agent') ?? '';
  if (client && secret && !isBot(ua)) {
    const url = new URL(request.url);
    await client
      .mutation(api.analytics.recordDownload, {
        secret,
        platform,
        referrer: request.headers.get('referer') ?? undefined,
        utmSource: url.searchParams.get('utm_source') ?? url.searchParams.get('ref') ?? undefined,
        ...geo(request),
        ...parseUserAgent(ua),
      })
      .catch((error: unknown) => console.error('Download count failed', error));
  }
  return Response.redirect(DOWNLOADS[platform], 302);
}
