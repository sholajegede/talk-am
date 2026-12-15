import type { Metadata, Viewport } from 'next';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import './globals.css';
import { Tracker } from '@/components/tracker';

const DESCRIPTION =
  'Speak in your language and get it written properly. Free voice typing for messages, journals, stories and lesson notes in English, Pidgin, Yorùbá, Hausa and Igbo, even mixed in one sentence.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://talk-am.sholajegede.com'),
  title: 'Talk Am: voice typing that understands Pidgin, Yorùbá, Hausa and Igbo',
  description: DESCRIPTION,
  openGraph: {
    type: 'website',
    siteName: 'Talk Am',
    title: 'Talk Am: talk the way you talk',
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Talk Am: talk the way you talk',
    description: DESCRIPTION,
  },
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
