import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Dashboard } from '@/components/admin/dashboard';
import { adminCookie, isAdmin } from '@/lib/server/analytics';
import './admin.css';

export const metadata: Metadata = {
  title: 'Talk Am admin',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ wrong?: string }> }) {
  const store = await cookies();
  if (isAdmin(store.get(adminCookie.name)?.value)) return <Dashboard />;
  const { wrong } = await searchParams;
  return (
    <main className="ad-login">
      <form method="post" action="/api/admin/login" data-no-track>
        <p className="ad-mark">
          Talk <span>Am</span> admin
        </p>
        <label>
          <span>Password</span>
          <input type="password" name="password" autoComplete="current-password" required autoFocus />
        </label>
        {wrong && <p className="ad-error">That password is not right.</p>}
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
