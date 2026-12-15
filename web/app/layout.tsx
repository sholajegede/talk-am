import type { Metadata, Viewport } from 'next';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Talk Am: voice typing that understands Pidgin, Yorùbá, Hausa and Igbo',
  description:
    'Free, open-source voice typing for Mac and Windows. Mix English, Pidgin, Yorùbá, Hausa and Igbo in one sentence and get clean text in any app. Bring your own keys.',
  openGraph: {
    title: 'Talk Am: talk the way you talk',
    description: 'Voice typing for Mac and Windows that understands English, Pidgin, Yorùbá, Hausa and Igbo in the same sentence.',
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
