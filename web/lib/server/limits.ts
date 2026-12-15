/**
 * Keeps the free demo affordable. Each visitor gets a few tries an hour, and the whole site
 * has a daily cap. With Upstash Redis configured the counts are shared across server
 * instances; without it each instance counts on its own, which is fine for a laptop.
 */
const PER_HOUR = Number(process.env.DEMO_PER_HOUR ?? 8);
const PER_DAY = Number(process.env.DEMO_PER_DAY ?? 400);
const HOUR = 3600;
const DAY = 86_400;

const local = new Map<string, { count: number; resetAt: number }>();

async function redisIncrement(key: string, seconds: number): Promise<number | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, String(seconds), 'NX'],
    ]),
    cache: 'no-store',
  });
  if (!response.ok) return null;
  const [incr] = (await response.json()) as [{ result: number }];
  return incr.result;
}

function localIncrement(key: string, seconds: number, now: number): number {
  const current = local.get(key);
  if (!current || current.resetAt <= now) {
    local.set(key, { count: 1, resetAt: now + seconds * 1000 });
    return 1;
  }
  current.count += 1;
  return current.count;
}

async function increment(key: string, seconds: number, now: number): Promise<number> {
  return (await redisIncrement(key, seconds).catch(() => null)) ?? localIncrement(key, seconds, now);
}

function visitor(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
}

export async function refuse(request: Request, now = Date.now()): Promise<string | null> {
  const day = Math.floor(now / (DAY * 1000));
  const hour = Math.floor(now / (HOUR * 1000));
  if ((await increment(`talkam:day:${day}`, DAY, now)) > PER_DAY) {
    return 'The free demo is full for today. Download Talk Am and use your own keys.';
  }
  if ((await increment(`talkam:ip:${visitor(request)}:${hour}`, HOUR, now)) > PER_HOUR) {
    return 'That is the limit for the demo this hour. Download Talk Am to keep going.';
  }
  return null;
}

export function resetLimits(): void {
  local.clear();
}
