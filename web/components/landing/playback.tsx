'use client';

import { useEffect, useState } from 'react';

type Lang = 'en' | 'pcm' | 'yo' | 'ha' | 'ig';

interface Word {
  text: string;
  lang: Lang;
  /** Filler or a correction the writing step removes. */
  drop?: boolean;
}

interface Example {
  label: string;
  said: Word[];
  spoke: { text: string; lang: Lang };
  english: string;
}

const LABELS: Record<Lang, string> = { en: 'English', pcm: 'Pidgin', yo: 'Yorùbá', ha: 'Hausa', ig: 'Igbo' };

const EXAMPLES: Example[] = [
  {
    label: 'Pidgin and Yorùbá',
    said: [
      { text: 'ehm', lang: 'en', drop: true },
      { text: 'the landlord don call again,', lang: 'pcm' },
      { text: 'ẹ jọ̀ọ́', lang: 'yo' },
      { text: 'make we pay am by Friday', lang: 'pcm' },
    ],
    spoke: { text: 'The landlord don call again. Ẹ jọ̀ọ́, make we pay am by Friday.', lang: 'yo' },
    english: "The landlord called again. Please, let's pay him by Friday.",
  },
  {
    label: 'English and Hausa',
    said: [
      { text: 'the meeting has moved to', lang: 'en' },
      { text: 'Thursday, no wait,', lang: 'en', drop: true },
      { text: 'Friday.', lang: 'en' },
      { text: 'Sannu da aiki', lang: 'ha' },
      { text: 'everybody', lang: 'en' },
    ],
    spoke: { text: 'The meeting has moved to Friday. Sannu da aiki, everybody.', lang: 'ha' },
    english: 'The meeting has moved to Friday. Well done on your work, everyone.',
  },
  {
    label: 'Igbo and English',
    said: [
      { text: 'biko', lang: 'ig' },
      { text: 'remind me to buy', lang: 'en' },
      { text: 'ehm', lang: 'en', drop: true },
      { text: 'data for the router and call Chidi by seven', lang: 'en' },
    ],
    spoke: { text: 'Biko, remind me to buy data for the router and call Chidi by 7pm.', lang: 'ig' },
    english: 'Please remind me to buy data for the router and call Chidi by 7pm.',
  },
];

const WORD_MS = 260;
const HOLD_MS = 4200;

function languagesOf(example: Example): Lang[] {
  return [...new Set(example.said.filter((w) => !w.drop).map((w) => w.lang))];
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Plays examples of mixed speech turning into clean text, so visitors see it before they try it. */
export function Playback() {
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [out, setOut] = useState<'spoke' | 'english'>('spoke');
  const [paused, setPaused] = useState(false);
  const example = EXAMPLES[index]!;
  const words = example.said.flatMap((w, i) => w.text.split(' ').map((part) => ({ ...w, text: part, group: i })));
  const done = shown >= words.length;

  useEffect(() => {
    if (!done) {
      const timer = setTimeout(() => setShown((n) => n + 1), WORD_MS);
      return () => clearTimeout(timer);
    }
    if (paused || reducedMotion()) return;
    const timer = setTimeout(() => {
      setIndex((i) => (i + 1) % EXAMPLES.length);
      setShown(0);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [shown, done, paused]);

  const pick = (i: number) => {
    setIndex(i);
    setShown(0);
  };

  return (
    <div className="playback" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="pb-examples" role="tablist" aria-label="Examples">
        {EXAMPLES.map((e, i) => (
          <button key={e.label} role="tab" aria-selected={i === index} onClick={() => pick(i)}>
            {e.label}
          </button>
        ))}
      </div>

      <div className="pb-said">
        <p className="pb-label">You say</p>
        <p className="pb-speech" aria-label={example.said.map((w) => w.text).join(' ')}>
          {words.map((w, i) => (
            <span
              key={`${index}-${i}`}
              lang={w.lang === 'en' ? undefined : w.lang}
              className={[`w ${w.lang}`, i < shown ? 'in' : '', w.drop && done ? 'drop' : ''].join(' ')}
              aria-hidden
            >
              {w.text}{' '}
            </span>
          ))}
        </p>
        <p className={done ? 'pb-heard in' : 'pb-heard'}>
          Plotweaver heard{' '}
          {languagesOf(example).map((code) => (
            <span key={code} className={`chip ${code}`}>
              {LABELS[code]}
            </span>
          ))}
        </p>
      </div>

      <div className={done ? 'pb-typed in' : 'pb-typed'}>
        <div className="pb-typed-head">
          <p className="pb-label">Talk Am types</p>
          <div className="pb-out" role="radiogroup" aria-label="Write it in">
            <button role="radio" aria-checked={out === 'spoke'} onClick={() => setOut('spoke')}>
              As I spoke
            </button>
            <button role="radio" aria-checked={out === 'english'} onClick={() => setOut('english')}>
              English
            </button>
          </div>
        </div>
        <p className="pb-text" lang={out === 'spoke' ? example.spoke.lang : undefined}>
          {out === 'spoke' ? example.spoke.text : example.english}
        </p>
      </div>
      <p className="pb-note">Examples of what Talk Am types. Try your own with the microphone.</p>
    </div>
  );
}
