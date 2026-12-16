'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { campaign, flush, track, trackingAllowed } from '@/lib/client/analytics';

const SECTION_MIN_MS = 2500;

function labelFor(el: HTMLElement) {
  const text = el.getAttribute('data-track') || el.getAttribute('aria-label') || el.innerText || el.textContent || '';
  return text.replace(/\s+/g, ' ').trim().slice(0, 80) || el.tagName.toLowerCase();
}

/** Anonymous page, scroll, section and click events for the admin page. No names, no IP addresses. */
export function Tracker() {
  const pathname = usePathname();
  const pageStart = useRef(0);
  const currentPath = useRef(pathname);

  useEffect(() => {
    if (!trackingAllowed()) return;
    const onClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('a, button, [data-track], summary');
      if (!target || target.closest('[data-no-track]')) return;
      if (target instanceof HTMLAnchorElement && new URL(target.href).pathname.startsWith('/download/')) {
        const ref = campaign();
        if (ref) {
          const url = new URL(target.href);
          url.searchParams.set('ref', ref);
          target.href = url.toString();
        }
        flush(true);
      }
      track({ type: 'click', label: labelFor(target), href: target instanceof HTMLAnchorElement ? target.href : undefined });
    };
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      track({ type: 'time', path: currentPath.current, value: Date.now() - pageStart.current });
      pageStart.current = Date.now();
      flush(true);
    };
    document.addEventListener('click', onClick, { capture: true });
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('click', onClick, { capture: true });
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  useEffect(() => {
    if (!trackingAllowed() || pathname.startsWith('/admin')) return;
    currentPath.current = pathname;
    pageStart.current = Date.now();
    campaign();
    track({ type: 'pageview', path: pathname, label: document.title.slice(0, 120) });

    let maxScroll = 0;
    const reported = new Set<number>();
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - innerHeight;
      maxScroll = Math.max(maxScroll, total <= 0 ? 100 : Math.min(100, Math.round((scrollY / total) * 100)));
      for (const mark of [25, 50, 75, 100]) {
        if (maxScroll >= mark && !reported.has(mark)) {
          reported.add(mark);
          track({ type: 'scroll', path: pathname, value: mark });
        }
      }
    };
    addEventListener('scroll', onScroll, { passive: true });

    const visibleSince = new Map<Element, number>();
    const read = new Set<string>();
    const report = (el: Element, since: number) => {
      const id = el.getAttribute('data-section') || el.id;
      const dwell = Date.now() - since;
      if (!id || dwell < SECTION_MIN_MS || read.has(id)) return;
      read.add(id);
      track({ type: 'section', path: pathname, label: id, value: dwell });
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visibleSince.set(entry.target, Date.now());
          else {
            const since = visibleSince.get(entry.target);
            if (since) report(entry.target, since);
            visibleSince.delete(entry.target);
          }
        }
      },
      { rootMargin: '-35% 0px -35% 0px' },
    );
    const attach = setTimeout(() => document.querySelectorAll('[data-section], section[id]').forEach((el) => observer.observe(el)), 300);

    return () => {
      clearTimeout(attach);
      removeEventListener('scroll', onScroll);
      visibleSince.forEach((since, el) => report(el, since));
      observer.disconnect();
      track({ type: 'time', path: pathname, value: Date.now() - pageStart.current });
    };
  }, [pathname]);

  return null;
}
