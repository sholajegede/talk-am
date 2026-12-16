import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import { assertAdmin, assertSecret } from './lib';

const eventValidator = v.object({
  type: v.string(),
  path: v.string(),
  label: v.optional(v.string()),
  href: v.optional(v.string()),
  value: v.optional(v.number()),
  at: v.number(),
});

const placeValidator = {
  country: v.optional(v.string()),
  region: v.optional(v.string()),
  city: v.optional(v.string()),
  device: v.optional(v.string()),
  browser: v.optional(v.string()),
  os: v.optional(v.string()),
};

const contextValidator = v.object({
  ...placeValidator,
  referrer: v.optional(v.string()),
  utmSource: v.optional(v.string()),
  utmMedium: v.optional(v.string()),
  utmCampaign: v.optional(v.string()),
  language: v.optional(v.string()),
  screen: v.optional(v.string()),
});

const clip = (value: string | undefined, max = 200) => (value ? value.slice(0, max) : undefined);

export const ingest = mutation({
  args: { secret: v.string(), visitorId: v.string(), sessionId: v.string(), context: contextValidator, events: v.array(eventValidator) },
  handler: async (ctx, { secret, visitorId, sessionId, context, events }) => {
    assertSecret(secret);
    if (events.length === 0) return;
    const batch = events.slice(0, 100).sort((a, b) => a.at - b.at);
    const now = Date.now();
    const firstAt = Math.min(batch[0]!.at, now);
    const lastAt = Math.min(batch[batch.length - 1]!.at, now);

    const visitor = await ctx.db
      .query('visitors')
      .withIndex('by_visitorId', (q) => q.eq('visitorId', visitorId))
      .unique();
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_sessionId', (q) => q.eq('sessionId', sessionId))
      .unique();

    if (!visitor) {
      await ctx.db.insert('visitors', {
        visitorId,
        firstSeen: firstAt,
        lastSeen: lastAt,
        sessions: 1,
        firstReferrer: clip(context.referrer),
        country: context.country,
        region: context.region,
        city: context.city,
        device: context.device,
        browser: context.browser,
        os: context.os,
      });
    } else {
      await ctx.db.patch(visitor._id, {
        lastSeen: lastAt,
        sessions: session ? visitor.sessions : visitor.sessions + 1,
        country: context.country ?? visitor.country,
        city: context.city ?? visitor.city,
      });
    }

    const pageviews = batch.filter((e) => e.type === 'pageview');
    const clicks = batch.filter((e) => e.type === 'click').length;
    const lastPath = batch[batch.length - 1]!.path;

    if (!session) {
      await ctx.db.insert('sessions', {
        sessionId,
        visitorId,
        startedAt: firstAt,
        lastAt,
        entryPath: pageviews[0]?.path ?? batch[0]!.path,
        exitPath: lastPath,
        referrer: clip(context.referrer),
        utmSource: clip(context.utmSource, 80),
        utmMedium: clip(context.utmMedium, 80),
        utmCampaign: clip(context.utmCampaign, 80),
        language: clip(context.language, 20),
        screen: clip(context.screen, 20),
        returning: Boolean(visitor),
        pageviews: pageviews.length,
        clicks,
        country: context.country,
        region: context.region,
        city: context.city,
        device: context.device,
        browser: context.browser,
        os: context.os,
      });
    } else {
      await ctx.db.patch(session._id, {
        lastAt: Math.max(session.lastAt, lastAt),
        exitPath: lastPath,
        pageviews: session.pageviews + pageviews.length,
        clicks: session.clicks + clicks,
      });
    }

    for (const event of batch) {
      await ctx.db.insert('events', {
        sessionId,
        visitorId,
        type: event.type.slice(0, 20),
        path: event.path.slice(0, 300),
        label: clip(event.label, 120),
        href: clip(event.href, 300),
        value: event.value,
        at: Math.min(event.at, now),
      });
    }
  },
});

export const recordDownload = mutation({
  args: {
    secret: v.string(),
    platform: v.string(),
    referrer: v.optional(v.string()),
    utmSource: v.optional(v.string()),
    ...placeValidator,
  },
  handler: async (ctx, { secret, ...download }) => {
    assertSecret(secret);
    await ctx.db.insert('downloads', {
      ...download,
      platform: download.platform.slice(0, 20),
      referrer: clip(download.referrer),
      utmSource: clip(download.utmSource, 80),
      at: Date.now(),
    });
  },
});

export const recordDemo = mutation({
  args: {
    secret: v.string(),
    visitorId: v.optional(v.string()),
    sessionId: v.optional(v.string()),
    writeIn: v.string(),
    outcome: v.string(),
    languages: v.optional(v.array(v.string())),
    heard: v.optional(v.string()),
    text: v.optional(v.string()),
    seconds: v.optional(v.number()),
    tookMs: v.optional(v.number()),
    error: v.optional(v.string()),
    ...placeValidator,
  },
  handler: async (ctx, { secret, ...use }) => {
    assertSecret(secret);
    await ctx.db.insert('demoUses', {
      ...use,
      visitorId: clip(use.visitorId, 64),
      sessionId: clip(use.sessionId, 64),
      writeIn: use.writeIn.slice(0, 10),
      outcome: use.outcome.slice(0, 20),
      languages: use.languages?.slice(0, 6).map((l) => l.slice(0, 10)),
      heard: clip(use.heard, 2000),
      text: clip(use.text, 2000),
      error: clip(use.error, 200),
      at: Date.now(),
    });
  },
});

type Count = { key: string; count: number };

function top(map: Map<string, number>, limit = 10): Count[] {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, count]) => ({ key, count }));
}

function bump(map: Map<string, number>, key: string | undefined, by = 1) {
  const k = key && key.trim() ? key : 'Unknown';
  map.set(k, (map.get(k) ?? 0) + by);
}

function referrerHost(ref: string | undefined) {
  if (!ref) return 'Direct';
  try {
    return new URL(ref).hostname.replace(/^www\./, '') || 'Direct';
  } catch {
    return ref.slice(0, 60);
  }
}

const LANGUAGE_NAMES: Record<string, string> = { en: 'English', pcm: 'Pidgin', yo: 'Yorùbá', ha: 'Hausa', ig: 'Igbo' };
const languageName = (code: string) => LANGUAGE_NAMES[code] ?? code;

const place = (city: string | undefined, country: string | undefined) =>
  city ? `${city}${country ? `, ${country}` : ''}` : undefined;

export const overview = query({
  args: { adminKey: v.string(), days: v.number() },
  handler: async (ctx, { adminKey, days }) => {
    assertAdmin(adminKey);
    const now = Date.now();
    const span = Math.min(Math.max(days, 1), 365);
    const since = now - span * 86_400_000;
    const hourly = span <= 1;
    const bucketMs = hourly ? 3_600_000 : 86_400_000;

    const events = await ctx.db
      .query('events')
      .withIndex('by_at', (q) => q.gte('at', since))
      .take(60_000);
    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_startedAt', (q) => q.gte('startedAt', since))
      .take(20_000);
    const downloads = await ctx.db
      .query('downloads')
      .withIndex('by_at', (q) => q.gte('at', since))
      .take(20_000);

    const demoRows = await ctx.db
      .query('demoUses')
      .withIndex('by_at', (q) => q.gte('at', since))
      .take(20_000);

    const bucketCount = hourly ? 24 : span;
    const start = Math.floor(since / bucketMs) * bucketMs + bucketMs;
    const series = Array.from({ length: bucketCount }, (_, i) => ({
      t: start + i * bucketMs,
      pageviews: 0,
      visitors: new Set<string>(),
      downloads: 0,
    }));
    const bucketOf = (at: number) =>
      series[Math.min(series.length - 1, Math.max(0, Math.floor((at - start) / bucketMs)))]!;

    const visitors = new Set<string>();
    const pages = new Map<string, { views: number; visitors: Set<string>; time: number; timeCount: number; scroll: Map<string, number> }>();
    const clicks = new Map<string, { count: number; href?: string }>();
    const sections = new Map<string, { reads: number; dwell: number }>();
    const demo = new Map<string, number>();
    let pageviews = 0;

    for (const e of events) {
      visitors.add(e.visitorId);
      if (e.type === 'pageview') {
        pageviews += 1;
        const b = bucketOf(e.at);
        b.pageviews += 1;
        b.visitors.add(e.visitorId);
        const p = pages.get(e.path) ?? { views: 0, visitors: new Set(), time: 0, timeCount: 0, scroll: new Map() };
        p.views += 1;
        p.visitors.add(e.visitorId);
        pages.set(e.path, p);
      } else if (e.type === 'scroll' && typeof e.value === 'number') {
        const p = pages.get(e.path);
        if (p) p.scroll.set(e.sessionId, Math.max(p.scroll.get(e.sessionId) ?? 0, e.value));
      } else if (e.type === 'time' && typeof e.value === 'number') {
        const p = pages.get(e.path);
        if (p) {
          p.time += e.value;
          p.timeCount += 1;
        }
      } else if (e.type === 'click') {
        const label = e.label || e.href || 'Unlabeled';
        const c = clicks.get(label) ?? { count: 0, href: e.href };
        c.count += 1;
        clicks.set(label, c);
      } else if (e.type === 'section' && e.label) {
        const s = sections.get(e.label) ?? { reads: 0, dwell: 0 };
        s.reads += 1;
        s.dwell += e.value ?? 0;
        sections.set(e.label, s);
      }
    }

    const referrers = new Map<string, number>();
    const countries = new Map<string, number>();
    const cities = new Map<string, number>();
    const devices = new Map<string, number>();
    const browsers = new Map<string, number>();
    const oses = new Map<string, number>();
    const campaigns = new Map<string, number>();
    let bounces = 0;
    let duration = 0;
    let returning = 0;
    for (const s of sessions) {
      bump(referrers, referrerHost(s.referrer));
      bump(countries, s.country);
      bump(cities, place(s.city, s.country));
      bump(devices, s.device);
      bump(browsers, s.browser);
      bump(oses, s.os);
      if (s.utmSource) bump(campaigns, [s.utmSource, s.utmMedium, s.utmCampaign].filter(Boolean).join(' / '));
      if (s.pageviews <= 1 && s.clicks === 0) bounces += 1;
      if (s.returning) returning += 1;
      duration += Math.max(0, s.lastAt - s.startedAt);
    }

    let demoWorked = 0;
    for (const d of demoRows) {
      if (d.outcome !== 'written') continue;
      demoWorked += 1;
      bump(demo, (d.languages ?? []).map(languageName).join(' + ') || 'Not reported');
    }

    const byPlatform = new Map<string, number>();
    const downloadCountries = new Map<string, number>();
    const downloadCities = new Map<string, number>();
    const downloadOs = new Map<string, number>();
    const downloadSources = new Map<string, number>();
    for (const d of downloads) {
      bucketOf(d.at).downloads += 1;
      bump(byPlatform, d.platform);
      bump(downloadCountries, d.country);
      bump(downloadCities, place(d.city, d.country));
      bump(downloadOs, d.os);
      bump(downloadSources, d.utmSource ?? referrerHost(d.referrer));
    }

    return {
      range: { days: span, since, now, hourly },
      totals: {
        pageviews,
        visitors: visitors.size,
        sessions: sessions.length,
        downloads: downloads.length,
        demoUses: demoRows.length,
        demoWorked,
        avgDurationMs: sessions.length ? Math.round(duration / sessions.length) : 0,
        bounceRate: sessions.length ? bounces / sessions.length : 0,
        returningRate: sessions.length ? returning / sessions.length : 0,
        downloadRate: visitors.size ? downloads.length / visitors.size : 0,
      },
      series: series.map((b) => ({ t: b.t, pageviews: b.pageviews, visitors: b.visitors.size, downloads: b.downloads })),
      pages: [...pages.entries()]
        .sort((a, b) => b[1].views - a[1].views)
        .slice(0, 15)
        .map(([path, p]) => {
          const reached = [...p.scroll.values()];
          return {
            path,
            views: p.views,
            visitors: p.visitors.size,
            avgTimeMs: p.timeCount ? Math.round(p.time / p.timeCount) : 0,
            reachedEnd: reached.length ? reached.filter((s) => s >= 100).length / reached.length : 0,
            reachedHalf: reached.length ? reached.filter((s) => s >= 50).length / reached.length : 0,
          };
        }),
      sections: [...sections.entries()]
        .sort((a, b) => b[1].reads - a[1].reads)
        .map(([key, s]) => ({ key, reads: s.reads, avgDwellMs: s.reads ? Math.round(s.dwell / s.reads) : 0 })),
      clicks: [...clicks.entries()]
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 15)
        .map(([label, c]) => ({ key: label, count: c.count })),
      demo: top(demo),
      referrers: top(referrers),
      campaigns: top(campaigns),
      countries: top(countries, 15),
      cities: top(cities, 10),
      devices: top(devices),
      browsers: top(browsers),
      os: top(oses),
      downloads: {
        platforms: top(byPlatform),
        countries: top(downloadCountries, 10),
        cities: top(downloadCities, 10),
        os: top(downloadOs),
        sources: top(downloadSources),
      },
    };
  },
});

export const live = query({
  args: { adminKey: v.string() },
  handler: async (ctx, { adminKey }) => {
    assertAdmin(adminKey);
    const since = Date.now() - 5 * 60_000;
    const active = await ctx.db
      .query('sessions')
      .withIndex('by_lastAt', (q) => q.gte('lastAt', since))
      .take(200);
    return active.map((s) => ({
      id: s._id,
      path: s.exitPath,
      country: s.country ?? null,
      city: s.city ?? null,
      device: s.device ?? null,
      lastAt: s.lastAt,
    }));
  },
});

function anonymousName(visitorId: string) {
  let hash = 0;
  for (const ch of visitorId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return `Visitor ${hash.toString(36).slice(0, 5).toUpperCase()}`;
}

export const recentSessions = query({
  args: { adminKey: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { adminKey, limit }) => {
    assertAdmin(adminKey);
    const rows = await ctx.db
      .query('sessions')
      .withIndex('by_lastAt')
      .order('desc')
      .take(Math.min(limit ?? 25, 60));
    return Promise.all(
      rows.map(async (s) => {
        const events = await ctx.db
          .query('events')
          .withIndex('by_session', (q) => q.eq('sessionId', s.sessionId))
          .take(200);
        return {
          id: s._id,
          visitor: anonymousName(s.visitorId),
          returning: s.returning,
          startedAt: s.startedAt,
          lastAt: s.lastAt,
          durationMs: Math.max(0, s.lastAt - s.startedAt),
          referrer: referrerHost(s.referrer),
          campaign: s.utmSource ? [s.utmSource, s.utmMedium, s.utmCampaign].filter(Boolean).join(' / ') : null,
          country: s.country ?? null,
          city: s.city ?? null,
          device: s.device ?? null,
          browser: s.browser ?? null,
          os: s.os ?? null,
          journey: events
            .filter((e) => e.type === 'pageview' || e.type === 'click' || e.type === 'section' || e.type === 'demo')
            .map((e) => ({ type: e.type, label: e.label ?? e.path, at: e.at })),
        };
      }),
    );
  },
});

export const recentDownloads = query({
  args: { adminKey: v.string() },
  handler: async (ctx, { adminKey }) => {
    assertAdmin(adminKey);
    const rows = await ctx.db.query('downloads').withIndex('by_at').order('desc').take(30);
    return rows.map((d) => ({
      id: d._id,
      at: d.at,
      platform: d.platform,
      country: d.country ?? null,
      city: d.city ?? null,
      os: d.os ?? null,
      device: d.device ?? null,
      source: d.utmSource ?? referrerHost(d.referrer),
    }));
  },
});

export const recentDemos = query({
  args: { adminKey: v.string() },
  handler: async (ctx, { adminKey }) => {
    assertAdmin(adminKey);
    const rows = await ctx.db.query('demoUses').withIndex('by_at').order('desc').take(50);
    return rows.map((d) => ({
      id: d._id,
      at: d.at,
      visitor: d.visitorId ? anonymousName(d.visitorId) : null,
      writeIn: d.writeIn,
      outcome: d.outcome,
      languages: (d.languages ?? []).map(languageName),
      heard: d.heard ?? null,
      text: d.text ?? null,
      seconds: d.seconds ?? null,
      tookMs: d.tookMs ?? null,
      error: d.error ?? null,
      country: d.country ?? null,
      city: d.city ?? null,
      device: d.device ?? null,
      browser: d.browser ?? null,
      os: d.os ?? null,
    }));
  },
});
