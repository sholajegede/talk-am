/** Writes come only from the website's own server, which holds this secret. */
export function assertSecret(secret: string) {
  const expected = process.env.INGEST_SECRET;
  if (!expected || secret !== expected) throw new Error('Unauthorized');
}

/** Reads come only from the admin page's server, which holds this key. */
export function assertAdmin(key: string) {
  const expected = process.env.ANALYTICS_ADMIN_KEY;
  if (!expected || key !== expected) throw new Error('Unauthorized');
}
