import { adminCookie } from '@/lib/server/analytics';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const headers = new Headers({ Location: new URL('/admin', request.url).toString() });
  headers.append('Set-Cookie', `${adminCookie.name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  return new Response(null, { status: 303, headers });
}
