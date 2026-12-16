type TrackEvent = { type: string; path: string; label?: string; href?: string; value?: number; at: number };

const VISITOR_KEY = 'ta_vid';
const SESSION_KEY = 'ta_sid';
const CAMPAIGN_KEY = 'ta_ref';
const SESSION_IDLE_MS = 30 * 60 * 1000;

let memoryVisitor: string | undefined;
let memorySession: { id: string; at: number } | undefined;
let queue: TrackEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let contextSent = false;

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    memoryVisitor ??= randomId();
    return memoryVisitor;
  }
}

function sessionId(): string {
  const now = Date.now();
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const parsed = raw ? (JSON.parse(raw) as { id: string; at: number }) : null;
    const session = parsed && now - parsed.at < SESSION_IDLE_MS ? { id: parsed.id, at: now } : { id: randomId(), at: now };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session.id;
  } catch {
    memorySession = memorySession && now - memorySession.at < SESSION_IDLE_MS ? { ...memorySession, at: now } : { id: randomId(), at: now };
    return memorySession.id;
  }
}

/** Browsers that ask not to be tracked are not. */
export function trackingAllowed() {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !(nav.globalPrivacyControl || nav.doNotTrack === '1');
}

/** Where this visit came from, kept for the session so a download later is credited to it. */
export function campaign(): string | null {
  try {
    const url = new URL(location.href);
    const fromUrl = url.searchParams.get('utm_source') ?? url.searchParams.get('ref');
    if (fromUrl) sessionStorage.setItem(CAMPAIGN_KEY, fromUrl.slice(0, 80));
    return sessionStorage.getItem(CAMPAIGN_KEY);
  } catch {
    return null;
  }
}

function context() {
  const url = new URL(location.href);
  const referrer = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : undefined;
  return {
    referrer,
    utmSource: url.searchParams.get('utm_source') ?? url.searchParams.get('ref') ?? undefined,
    utmMedium: url.searchParams.get('utm_medium') ?? undefined,
    utmCampaign: url.searchParams.get('utm_campaign') ?? undefined,
    language: navigator.language,
    screen: `${screen.width}x${screen.height}`,
  };
}

export function flush(useBeacon = false) {
  if (typeof window === 'undefined' || queue.length === 0) return;
  const events = queue;
  queue = [];
  if (timer) clearTimeout(timer);
  timer = undefined;
  const payload = JSON.stringify({ visitorId: visitorId(), sessionId: sessionId(), context: contextSent ? {} : context(), events });
  contextSent = true;
  if (useBeacon && navigator.sendBeacon) {
    navigator.sendBeacon('/api/track', new Blob([payload], { type: 'text/plain' }));
    return;
  }
  void fetch('/api/track', { method: 'POST', body: payload, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(
    () => undefined,
  );
}

/** The visitor and visit, so the server can link a demo try to the visit it came from. */
export function trackingIds(): { visitorId: string; sessionId: string } | null {
  if (typeof window === 'undefined' || !trackingAllowed()) return null;
  return { visitorId: visitorId(), sessionId: sessionId() };
}

export function track(event: Omit<TrackEvent, 'at' | 'path'> & { path?: string }) {
  if (typeof window === 'undefined' || !trackingAllowed()) return;
  queue.push({ ...event, path: event.path ?? location.pathname, at: Date.now() });
  if (queue.length >= 20) flush();
  else if (!timer) timer = setTimeout(() => flush(), 4000);
}
