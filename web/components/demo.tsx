'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon, MicIcon } from '@/components/icons';
import { Waveform } from '@/components/waveform';
import { track } from '@/lib/client/analytics';
import { DictateError, sendDictation, type Dictation } from '@/lib/client/api';
import { MAX_SECONDS, Recorder } from '@/lib/client/recorder';
import { loadWriteIn, saveWriteIn } from '@/lib/client/settings';
import { languageLabel, WRITE_IN, type WriteIn } from '@/lib/languages';

type Status = 'idle' | 'listening' | 'writing';

const NIGERIAN = new Set(['pcm', 'yo', 'ha', 'ig']);
const LIME = '#C5FF00';

function langOf(codes: string[]): string | undefined {
  return codes.find((code) => NIGERIAN.has(code)) ?? codes[0];
}

function listOf(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** The live demo: the same hold-to-talk the app has, in the browser, on the site's own keys. */
export function Demo() {
  const [writeIn, setWriteIn] = useState<WriteIn>(loadWriteIn);
  const [status, setStatus] = useState<Status>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Dictation | null>(null);
  const [copied, setCopied] = useState(false);

  const recorder = useRef<Recorder | null>(null);
  const level = useRef(0);
  const holding = useRef(false);
  const writeInRef = useRef(writeIn);

  useEffect(() => () => recorder.current?.close(), []);

  useEffect(() => {
    if (status !== 'listening') return;
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 250);
    return () => clearInterval(timer);
  }, [status]);

  const choose = (value: WriteIn) => {
    writeInRef.current = value;
    setWriteIn(value);
    saveWriteIn(value);
  };

  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Some browsers only allow copying straight after a tap. The Copy button covers that.
    }
  }, []);

  const finish = useCallback(async () => {
    if (!holding.current) return;
    holding.current = false;
    level.current = 0;
    const wav = recorder.current?.stop() ?? null;
    if (!wav) {
      setStatus('idle');
      setError('Keep holding while you talk, then let go.');
      return;
    }
    setStatus('writing');
    try {
      const dictation = await sendDictation(wav, writeInRef.current);
      setResult(dictation);
      track({ type: 'demo', label: dictation.languages.map(languageLabel).join(' + ') || 'Not reported' });
      void copy(dictation.text);
    } catch (e) {
      setError(e instanceof DictateError ? e.message : 'The demo is offline. Check your connection and try again.');
    } finally {
      setStatus('idle');
    }
  }, [copy]);

  const begin = useCallback(async () => {
    if (holding.current || status === 'writing') return;
    holding.current = true;
    setError(null);
    setElapsed(0);
    try {
      recorder.current ??= new Recorder();
      await recorder.current.start(
        (value) => {
          level.current = value;
        },
        () => void finish(),
      );
      if (holding.current) setStatus('listening');
      else recorder.current.stop();
    } catch {
      holding.current = false;
      setStatus('idle');
      setError('Allow the microphone for this page in your browser, then hold again.');
    }
  }, [finish, status]);

  const into = result && result.writeIn !== 'spoken' ? languageLabel(result.writeIn) : null;

  return (
    <div className="demo" id="try">
      <div className="demo-head">
        <p className="demo-title">Try it now</p>
        <p className="demo-note">Free demo, up to {MAX_SECONDS} seconds</p>
      </div>

      <div className="picker" role="radiogroup" aria-label="Write it in">
        {WRITE_IN.map((option) => (
          <button
            key={option.code}
            role="radio"
            aria-checked={writeIn === option.code}
            lang={NIGERIAN.has(option.code) ? option.code : undefined}
            onClick={() => choose(option.code as WriteIn)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <button
        className={`note ${status}`}
        disabled={status === 'writing'}
        aria-label={status === 'listening' ? 'Listening. Let go to finish.' : 'Hold to talk'}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          void begin();
        }}
        onPointerUp={() => void finish()}
        onPointerCancel={() => void finish()}
        onKeyDown={(event) => {
          if (event.code !== 'Space' || event.repeat) return;
          event.preventDefault();
          void begin();
        }}
        onKeyUp={(event) => {
          if (event.code !== 'Space') return;
          event.preventDefault();
          void finish();
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span className="note-state">
          {status === 'listening' && (
            <>
              <span className="dot" aria-hidden />
              <span className="time">{clock(elapsed)}</span>
            </>
          )}
          {status === 'idle' && <span className="note-title">Hold to talk</span>}
          {status === 'writing' && <span className="note-title">Writing</span>}
        </span>
        <Waveform level={level} active={status === 'listening'} color={LIME} />
        <span className="mic" aria-hidden>
          <MicIcon size={24} />
        </span>
      </button>

      <p className={error ? 'under error' : 'under'} role={error ? 'alert' : undefined}>
        {error ??
          (status === 'listening'
            ? 'Let go when you finish.'
            : 'Mix your languages the way you would with a friend.')}
      </p>

      <p className="demo-privacy">Your recording isn&apos;t kept. The text of demo tries is, to improve Talk Am.</p>

      {status === 'writing' && (
        <div className="msg pending" aria-label="Writing">
          <span className="line" />
          <span className="line short" />
        </div>
      )}

      {result && status !== 'writing' && (
        <article className="msg" aria-live="polite">
          <p className="msg-text" lang={result.writeIn === 'spoken' ? langOf(result.languages) : result.writeIn}>
            {result.text}
          </p>
          <div className="msg-foot">
            <span className="heard">
              Heard {listOf(result.languages.map(languageLabel)) || 'you'}
              {into ? `, written in ${into}` : ''}
            </span>
            <button className={copied ? 'copy done' : 'copy'} onClick={() => void copy(result.text)}>
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <details>
            <summary>What you said</summary>
            <p lang={langOf(result.languages)}>{result.heard}</p>
          </details>
        </article>
      )}
    </div>
  );
}
