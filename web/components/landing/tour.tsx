'use client';

import Image from 'next/image';
import { useState } from 'react';

const SCREENS = [
  { id: 'home', label: 'Home', caption: 'The words you have dictated, the time you have saved and the languages you mix.' },
  {
    id: 'write',
    label: 'Write',
    caption: 'Journal entries, drafts, notes and letters, talked out for up to ten minutes at a time and kept on your computer.',
  },
  { id: 'history', label: 'History', caption: 'Every dictation and command, searchable, kept only on your computer.' },
  {
    id: 'notes',
    label: 'Voice notes',
    caption: 'Drop in a WhatsApp voice note and read it as text. Press Listen to hear it in another language.',
  },
  { id: 'styles', label: 'Styles', caption: 'Casual in chats, polished in email, exact in code editors. Pick your own per app.' },
  { id: 'settings', label: 'Settings', caption: 'Your Plotweaver key and the model you write with, stored in your keychain.' },
];

/** Tabs over real screens of the desktop app. */
export function Tour() {
  const [active, setActive] = useState(SCREENS[0]!.id);
  const screen = SCREENS.find((s) => s.id === active)!;
  return (
    <div className="tour">
      <div className="tour-tabs" role="tablist" aria-label="App screens">
        {SCREENS.map((s) => (
          <button key={s.id} role="tab" aria-selected={active === s.id} onClick={() => setActive(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <p className="tour-caption">{screen.caption}</p>
      <div className="window">
        <div className="window-bar">
          <span />
          <span />
          <span />
          <p>Talk Am</p>
        </div>
        <Image
          key={screen.id}
          src={`/app/${screen.id}.webp`}
          alt={`The Talk Am ${screen.label} screen`}
          width={2080}
          height={1360}
          sizes="(min-width: 1100px) 1040px, 100vw"
          priority={screen.id === 'home'}
        />
      </div>
    </div>
  );
}
