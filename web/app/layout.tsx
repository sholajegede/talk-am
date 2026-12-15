import type { Metadata, Viewport } from 'next';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import './globals.css';

const DESCRIPTION =
  'Hold one key and talk. Free, open-source voice typing for Mac that understands English, Pidgin, Yorùbá, Hausa and Igbo in the same sentence.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://talk-am-ten.vercel.app'),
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
      <body>{children}</body>
    </html>
  );
}
