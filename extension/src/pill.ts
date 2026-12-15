import type { PillState } from './messages';

const BARS = 14;

const CSS = `
:host { all: initial; }
.pill {
  position: fixed; left: 50%; bottom: 28px; z-index: 2147483647;
  transform: translate(-50%, 12px); opacity: 0; pointer-events: none;
  display: flex; align-items: center; gap: 12px;
  max-width: min(520px, calc(100vw - 32px)); min-height: 44px; box-sizing: border-box;
  padding: 10px 18px 10px 14px; border-radius: 999px;
  background: #0a1c1f; color: #f2f4f0; box-shadow: 0 10px 30px rgba(10, 28, 31, 0.35);
  font: 500 14px/1.35 ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif;
  transition: opacity 140ms ease, transform 140ms ease;
}
.pill.on { opacity: 1; transform: translate(-50%, 0); }
.mark { flex: none; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: #c5ff00; color: #0a1c1f; font-weight: 800; font-size: 12px; }
.levels { display: flex; align-items: center; gap: 3px; height: 22px; }
.levels i { width: 3px; height: 100%; border-radius: 2px; background: #c5ff00; transform: scaleY(0.12); transition: transform 60ms linear; }
.dots { display: flex; gap: 4px; }
.dots i { width: 6px; height: 6px; border-radius: 50%; background: #c5ff00; animation: blink 1s infinite ease-in-out; }
.dots i:nth-child(2) { animation-delay: 0.15s; }
.dots i:nth-child(3) { animation-delay: 0.3s; }
.speaker { display: flex; align-items: flex-end; gap: 3px; height: 16px; }
.speaker i { width: 3px; height: 100%; border-radius: 2px; background: #c5ff00; animation: say 0.8s ease-in-out infinite alternate; }
.speaker i:nth-child(2) { animation-delay: 0.2s; }
.speaker i:nth-child(3) { animation-delay: 0.4s; }
.hint { color: #a9b6b2; }
.error .mark { background: #ff8a65; }
@keyframes blink { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
@keyframes say { from { transform: scaleY(0.3); } }
@media (prefers-reduced-motion: reduce) {
  .pill, .levels i { transition: none; }
  .dots i, .speaker i { animation: none; }
}
`;

export type PillView = PillState | { state: 'note'; message: string };

/** The small status pill at the bottom of the page. It lives in a closed shadow root so the page's styles cannot reach it. */
export class Pill {
  private readonly box: HTMLDivElement;
  private bars: HTMLElement[] = [];
  private hideTimer = 0;

  constructor() {
    const host = document.createElement('talk-am-pill');
    const root = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    this.box = document.createElement('div');
    this.box.className = 'pill';
    this.box.setAttribute('role', 'status');
    this.box.setAttribute('aria-live', 'polite');
    root.append(style, this.box);
    (document.body ?? document.documentElement).append(host);
  }

  show(view: PillView, hint = '') {
    clearTimeout(this.hideTimer);
    this.box.className = `pill on ${view.state}`;
    this.box.replaceChildren();
    this.bars = [];
    const add = (tag: string, className: string, text = '') => {
      const element = document.createElement(tag);
      element.className = className;
      element.textContent = text;
      this.box.append(element);
      return element;
    };
    const group = (className: string, count: number) => {
      const element = add('span', className);
      element.setAttribute('aria-hidden', 'true');
      return Array.from({ length: count }, () => element.appendChild(document.createElement('i')));
    };

    switch (view.state) {
      case 'idle':
        this.box.className = 'pill';
        return;
      case 'listening':
        this.bars = group('levels', BARS);
        add('span', 'label', view.mode === 'command' ? 'Say what to do' : 'Listening');
        if (hint) add('span', 'hint', hint);
        return;
      case 'writing':
        group('dots', 3);
        add('span', 'label', 'Writing');
        return;
      case 'reading':
        group('speaker', 3);
        add('span', 'label', `Reading in ${view.language}`);
        if (hint) add('span', 'hint', hint);
        return;
      case 'error':
      case 'note':
        add('span', 'mark', view.state === 'error' ? '!' : 'T');
        add('span', 'label', view.message);
        this.hideTimer = window.setTimeout(() => this.show({ state: 'idle' }), 5000);
        return;
    }
  }

  level(value: number) {
    if (!this.bars.length) return;
    const bars = this.bars;
    for (let i = 0; i < bars.length - 1; i++) bars[i]!.style.transform = bars[i + 1]!.style.transform;
    bars[bars.length - 1]!.style.transform = `scaleY(${Math.max(0.12, Math.min(1, value))})`;
  }
}
