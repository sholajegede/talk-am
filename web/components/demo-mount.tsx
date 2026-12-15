'use client';

import { useSyncExternalStore } from 'react';
import { Demo } from '@/components/demo';

const subscribe = () => () => undefined;

/** The demo reads browser storage and the microphone, so it renders in the browser only. */
export function DemoMount() {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  return inBrowser ? <Demo /> : <div className="demo" aria-hidden />;
}
