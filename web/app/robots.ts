import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/** Search engines and AI assistants are welcome on the site; the admin, the API and download redirects are not for crawling. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/download/'] }],
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
