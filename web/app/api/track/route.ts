import { api } from '@/convex/_generated/api';
import { convex, geo, ingestSecret, isBot, isCrossSite, parseUserAgent } from '@/lib/server/analytics';

export const runtime = 'nodejs';

type TrackBody = { visitorId?: unknown; sessionId?: unknown; context?: Record<string, unknown>; events?: unknown };

const str = (value: unknown, max = 300) => (typeof value === 'string' && value ? value.slice(0, max) : undefined);

export async function POST(request: Request): Promise<Response> {
  if (isCrossSite(request)) return new Response(null, { status: 403 });
  const client = convex();
  const secret = ingestSecret();
  const ua = request.headers.get('user-agent') ?? '';
  if (!client || !secret || isBot(ua)) return new Response(null, { status: 204 });

  let body: TrackBody;
  try {
    body = JSON.parse(await request.text()) as TrackBody;
  } catch {
    return new Response(null, { status: 400 });
  }
  const visitorId = str(body.visitorId, 64);
  const sessionId = str(body.sessionId, 64);
  if (!visitorId || !sessionId || !Array.isArray(body.events)) return new Response(null, { status: 400 });

  const events = body.events
    .slice(0, 100)
    .map((raw) => {
      const e = raw as Record<string, unknown>;
      const type = str(e.type, 20);
      const path = str(e.path, 300);
      if (!type || !path) return null;
      return {
        type,
        path,
        at: typeof e.at === 'number' && Number.isFinite(e.at) ? e.at : Date.now(),
        label: str(e.label, 120),
        href: str(e.href, 300),
        value: typeof e.value === 'number' && Number.isFinite(e.value) ? Math.round(e.value) : undefined,
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);
  if (events.length === 0) return new Response(null, { status: 204 });

  const ctx = body.context ?? {};
  try {
    await client.mutation(api.analytics.ingest, {
      secret,
      visitorId,
      sessionId,
      events,
      context: {
        ...geo(request),
        ...parseUserAgent(ua),
        referrer: str(ctx.referrer),
        utmSource: str(ctx.utmSource, 80),
        utmMedium: str(ctx.utmMedium, 80),
        utmCampaign: str(ctx.utmCampaign, 80),
        language: str(ctx.language, 20),
        screen: str(ctx.screen, 20),
      },
    });
  } catch (error) {
    console.error('Analytics ingest failed', error);
  }
  return new Response(null, { status: 204 });
}
