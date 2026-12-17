import type { Metadata, Viewport } from 'next';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import './globals.css';
import { Tracker } from '@/components/tracker';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: SITE.title,
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.author.name, url: SITE.author.url }],
  creator: SITE.author.name,
  category: 'productivity',
  keywords: [
    'voice typing Nigeria',
    'Pidgin speech to text',
    'Yoruba voice typing',
    'Hausa voice typing',
    'Igbo voice typing',
    'dictation app Mac',
    'dictation app Windows',
    'speech to text Nigerian languages',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: SITE.name,
    locale: 'en_NG',
    title: 'Talk Am: talk the way you talk',
    description: SITE.description,
  },
  twitter: {
    card: 'summary_large_image',
    creator: '@wani_shola',
    title: 'Talk Am: talk the way you talk',
    description: SITE.description,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F2F4F0',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Tracker />
      </body>
    </html>
  );
}
