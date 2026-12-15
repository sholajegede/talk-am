import { describe, expect, it } from 'vitest';
import { chunks, inParallel } from '@/lib/server/plotweaver';

describe('chunks', () => {
  it('keeps sentences whole', () => {
    expect(chunks('One two. Three four. Five.', 12)).toEqual(['One two.', 'Three four.', 'Five.']);
  });
  it('cuts a sentence longer than the limit', () => {
    expect(chunks('a'.repeat(25), 10)).toHaveLength(3);
  });
});

describe('inParallel', () => {
  it('keeps order', async () => {
    const out = await inParallel([30, 10, 20], async (ms) => {
      await new Promise((r) => setTimeout(r, ms));
      return ms;
    });
    expect(out).toEqual([30, 10, 20]);
  });
});
