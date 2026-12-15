'use client';

import { useState } from 'react';

const STEPS = [
  {
    title: 'Hold the key, in any app',
    body: 'Option and Space on a Mac, Ctrl, Shift and Space on Windows. Tap it once instead to talk hands-free.',
  },
  {
    title: 'Talk the way you talk',
    body: 'Switch between Pidgin, English and Yorùbá in the middle of a sentence. Plotweaver hears every language.',
  },
  {
    title: "Let go. It's typed.",
    body: 'Clean text appears at your cursor. No "ehm", no false starts, and when you correct yourself, only the correction.',
  },
];

function Visual({ step }: { step: number }) {
  if (step === 0) {
    return (
      <div className="visual keys-visual" aria-hidden>
        <span className="big-key">⌥</span>
        <span className="big-key wide">Space</span>
        <p>Hold to talk</p>
      </div>
    );
  }
  if (step === 1) {
    return (
      <div className="visual said-visual" aria-hidden>
        <p className="mixed-said">
          <span>ehm</span> <span className="pcm" lang="pcm">abeg</span>{' '}
          <span className="en">send the invoice before four,</span> <span className="yo" lang="yo">ẹ jọ̀ọ́</span>{' '}
          <span className="pcm" lang="pcm">tell Mama say I go call am tonight</span>
        </p>
        <p className="mixed-key">
          <span className="pcm">Pidgin</span>
          <span className="en">English</span>
          <span className="yo">Yorùbá</span>
        </p>
        <code>languages_detected: [&quot;pcm&quot;, &quot;en&quot;, &quot;yo&quot;]</code>
      </div>
    );
  }
  return (
    <div className="visual chat-visual" aria-hidden>
      <div className="chat-window">
        <div className="chat-bar">
          <span />
          <span />
          <span />
        </div>
        <div className="chat-body">
          <p className="bubble in">Did you see the invoice?</p>
          <p className="bubble out" lang="yo">
            Abeg, send the invoice before 4pm. Ẹ jọ̀ọ́, tell Mama say I go call am tonight.
          </p>
        </div>
      </div>
    </div>
  );
}

/** Three steps on the left; the picture on the right follows the one you pick. */
export function Steps() {
  const [active, setActive] = useState(0);
  return (
    <div className="steps">
      <div className="steps-list" role="tablist" aria-label="How Talk Am works">
        {STEPS.map((step, i) => (
          <button
            key={step.title}
            role="tab"
            aria-selected={active === i}
            className={active === i ? 'step on' : 'step'}
            onClick={() => setActive(i)}
          >
            <span className="step-title">{step.title}</span>
            {active === i && <span className="step-body">{step.body}</span>}
          </button>
        ))}
      </div>
      <div className="steps-visual" role="tabpanel">
        <Visual step={active} />
      </div>
    </div>
  );
}
