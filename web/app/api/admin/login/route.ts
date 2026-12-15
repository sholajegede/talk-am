import { adminCookie, passwordMatches } from '@/lib/server/analytics';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData().catch(() => null);
  const password = form?.get('password');
  const back = new URL('/admin', request.url);
  if (typeof password !== 'string' || !passwordMatches(password)) {
    back.searchParams.set('wrong', '1');
    return Response.redirect(back, 303);
  }
  const response = Response.redirect(back, 303);
  const headers = new Headers(response.headers);
  headers.append(
    'Set-Cookie',
    `${adminCookie.name}=${adminCookie.value()}; Path=/; Max-Age=${adminCookie.maxAge}; HttpOnly; Secure; SameSite=Lax`,
  );
  return new Response(null, { status: 303, headers });
}
