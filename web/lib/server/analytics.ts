import { createHmac, timingSafeEqual } from 'node:crypto';
import { ConvexHttpClient } from 'convex/browser';

let client: ConvexHttpClient | null | undefined;

/** Analytics turn on when the Convex deployment and the ingest secret are set; the site works without them. */
export function convex(): ConvexHttpClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL;
  client = url ? new ConvexHttpClient(url) : null;
  return client;
}

export const ingestSecret = () => process.env.INGEST_SECRET || null;
export const adminKey = () => process.env.ANALYTICS_ADMIN_KEY || null;

function decode(value: string | null) {
  if (!value) return undefined;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Vercel adds the visitor's approximate place to every request; no IP address is stored. */
export function geo(request: Request) {
  return {
    country: request.headers.get('x-vercel-ip-country') || undefined,
    region: decode(request.headers.get('x-vercel-ip-country-region')),
    city: decode(request.headers.get('x-vercel-ip-city')),
  };
}

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|fetch|curl|wget|python|axios|node-fetch|monitor|scan/i;

export const isBot = (userAgent: string) => !userAgent || BOT.test(userAgent);

export function parseUserAgent(ua: string) {
  const device = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'Mobile' : 'Desktop';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Other';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Android/.test(ua)
          ? 'Android'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Other';
  return { device, browser, os };
}

/** Requests from another site are refused, so nobody can fill the numbers from outside. */
export function isCrossSite(request: Request) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return true;
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

const ADMIN_COOKIE = 'talkam_admin';

function adminToken() {
  const password = process.env.ADMIN_PASSWORD;
  return password ? createHmac('sha256', password).update('talk-am-admin-v1').digest('hex') : null;
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function passwordMatches(given: string) {
  const password = process.env.ADMIN_PASSWORD;
  return Boolean(password && same(given, password));
}

export const adminCookie = {
  name: ADMIN_COOKIE,
  value: () => adminToken(),
  /** Thirty days. */
  maxAge: 60 * 60 * 24 * 30,
};

export function isAdmin(cookieValue: string | undefined) {
  const token = adminToken();
  return Boolean(token && cookieValue && same(cookieValue, token));
}
