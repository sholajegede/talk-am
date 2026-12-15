'use client';

import { useEffect, useRef } from 'react';

const BAR = 3;
const GAP = 3;
const STEP_MS = 45;

/**
 * Draws the microphone level as bars that scroll in from the right, like a voice note being
 * recorded. Reads the level from a ref so the page does not re-render on every sample.
 */
export function Waveform({
  level,
  active,
  color,
}: {
  level: React.RefObject<number>;
  active: boolean;
  color: string;
}) {
  const canvas = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;

    const history: number[] = [];
    let frame = 0;
    let last = 0;

    const draw = (time: number) => {
      const ratio = window.devicePixelRatio || 1;
      const width = element.clientWidth;
      const height = element.clientHeight;
      if (element.width !== Math.round(width * ratio)) {
        element.width = Math.round(width * ratio);
        element.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);

      const count = Math.floor(width / (BAR + GAP));
      if (active && time - last >= STEP_MS) {
        last = time;
        history.push(level.current ?? 0);
        if (history.length > count) history.splice(0, history.length - count);
      }

      context.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const value = history[history.length - count + i] ?? 0;
        const bar = Math.max(3, value * height);
        const x = i * (BAR + GAP);
        context.globalAlpha = active ? 1 : 0.35;
        context.beginPath();
        context.roundRect(x, (height - bar) / 2, BAR, bar, BAR / 2);
        context.fill();
      }

      if (active) frame = requestAnimationFrame(draw);
    };

    frame = requestAnimationFrame(draw);
    const resized = new ResizeObserver(() => {
      if (!active) frame = requestAnimationFrame(draw);
    });
    resized.observe(element);
    return () => {
      resized.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active, color, level]);

  return (
    <span className="wave" aria-hidden>
      <canvas ref={canvas} />
    </span>
  );
}
