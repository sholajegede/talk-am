/** Saying the trigger on its own types the text, with no model involved. */
export interface Snippet {
  trigger: string;
  text: string;
}

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function matchSnippet(spoken: string, snippets: Snippet[]): Snippet | undefined {
  const said = normalize(spoken);
  if (!said) return undefined;
  return snippets.find((s) => {
    const trigger = normalize(s.trigger);
    return trigger !== '' && (said === trigger || said === `insert ${trigger}`);
  });
}
