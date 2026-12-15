'use client';

import { useState } from 'react';

interface Audience {
  id: string;
  tab: string;
  title: string;
  who: string;
  steps: string[];
  where: string;
  said: string;
  saidLang?: string;
  written: string;
  writtenLang?: string;
}

const AUDIENCES: Audience[] = [
  {
    id: 'messages',
    tab: 'Messages',
    title: 'Reply in seconds, in any app.',
    who: 'For anyone who spends the day in WhatsApp, Slack, Gmail and LinkedIn.',
    steps: [
      'Click into the message box.',
      'Hold Fn and say it the way you would say it out loud.',
      'Let go. The clean message is typed for you, in the language you picked.',
    ],
    where: 'In WhatsApp, written in English',
    said: 'ehm abeg tell the client say the delivery go reach on Friday, no wait, Saturday',
    saidLang: 'pcm',
    written: 'Please tell the client the delivery will arrive on Saturday.',
  },
  {
    id: 'journal',
    tab: 'Journaling',
    title: 'Think out loud in the language you think in.',
    who: 'For journaling, and for letters to parents and grandparents in the language they read.',
    steps: [
      'Open Write and start a journal entry or a letter.',
      'Talk through your day for as long as you like, up to ten minutes at a time.',
      'Your own words come back with the spelling and tone marks right. Nothing is polished away.',
    ],
    where: 'In Write, as a journal entry',
    said: 'today was long but ọpẹ́ ni fún Ọlọ́run the project don finish, I wan rest this weekend',
    saidLang: 'yo',
    written: 'Today was long, but ọpẹ́ ni fún Ọlọ́run, the project don finish. I wan rest this weekend.',
    writtenLang: 'yo',
  },
  {
    id: 'writing',
    tab: 'Writing',
    title: 'Draft your book the way your characters talk.',
    who: 'For authors, bloggers, poets and scriptwriters who write in more than one language.',
    steps: [
      'Start a draft in Write.',
      'Talk the scene or the paragraph. Say "new paragraph" when you want one.',
      'Yorùbá, Igbo, Hausa and Pidgin lines stay inside your English, every tone mark in place.',
    ],
    where: 'In Write, as a draft',
    said: 'she looked at him and said open quote ṣé o ti jẹun question mark close quote new paragraph he shook his head',
    saidLang: 'yo',
    written: 'She looked at him and said, "Ṣé o ti jẹun?"\n\nHe shook his head.',
    writtenLang: 'yo',
  },
  {
    id: 'teaching',
    tab: 'Teaching',
    title: 'Lesson and sermon notes, without hunting for tone marks.',
    who: 'For teachers, students, pastors, imams and anyone who prepares something to say.',
    steps: [
      'Start notes in Write.',
      'Talk through the lesson, sermon or announcement the way you would deliver it.',
      'Get it back under headings and points, with references, names and dates written properly.',
    ],
    where: 'In Write, as notes',
    said: 'ẹ kú àárọ̀ class, today we are learning fractions, first what a fraction is, then adding fractions with the same denominator',
    saidLang: 'yo',
    written: '# Fractions\n- What a fraction is\n- Adding fractions with the same denominator',
  },
  {
    id: 'easier',
    tab: 'Easier typing',
    title: 'Talk normally. It comes out written.',
    who: 'For anyone who finds typing slow or painful: parents and grandparents, sore wrists, slow typists.',
    steps: [
      'Hold one key, in any app.',
      'Talk normally, in whichever language comes.',
      'Let go, and your words are written, with nothing to correct.',
    ],
    where: 'In any app, as spoken',
    said: 'nne m kedụ, I don reach house, make you no worry',
    saidLang: 'ig',
    written: 'Nne m, kedụ? I don reach house, make you no worry.',
    writtenLang: 'ig',
  },
];

function Written({ text, lang }: { text: string; lang?: string }) {
  const blocks: React.ReactNode[] = [];
  let points: string[] = [];
  const flush = () => {
    if (points.length)
      blocks.push(
        <ul key={`list-${blocks.length}`}>
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>,
      );
    points = [];
  };
  text.split('\n').forEach((line, i) => {
    if (line.startsWith('- ')) return void points.push(line.slice(2));
    flush();
    if (line.startsWith('# ')) blocks.push(<h4 key={i}>{line.slice(2)}</h4>);
    else if (line) blocks.push(<p key={i}>{line}</p>);
  });
  flush();
  return (
    <div className="aud-written" lang={lang}>
      {blocks}
    </div>
  );
}

/** Who Talk Am is for, each with how they use it and an example of what it writes. */
export function Audiences() {
  const [active, setActive] = useState(AUDIENCES[0]!.id);
  const audience = AUDIENCES.find((a) => a.id === active)!;
  return (
    <div className="audiences">
      <div className="aud-tabs" role="tablist" aria-label="Who it's for">
        {AUDIENCES.map((a) => (
          <button key={a.id} role="tab" aria-selected={a.id === active} onClick={() => setActive(a.id)}>
            {a.tab}
          </button>
        ))}
      </div>
      <div className="aud-panel" role="tabpanel">
        <div className="aud-copy">
          <h3>{audience.title}</h3>
          <p className="aud-who">{audience.who}</p>
          <ol className="aud-steps">
            {audience.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <div className="aud-example">
          <p className="aud-label">You say</p>
          <p className="aud-said" lang={audience.saidLang}>
            {audience.said}
          </p>
          <div className="aud-card">
            <p className="aud-label">{audience.where}</p>
            <Written text={audience.written} lang={audience.writtenLang} />
          </div>
        </div>
      </div>
    </div>
  );
}
