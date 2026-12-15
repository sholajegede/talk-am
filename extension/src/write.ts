/** Where the person was typing when they started talking. */
export interface Spot {
  element: HTMLElement;
  start?: number;
  end?: number;
  range?: Range;
}

type TextField = HTMLInputElement | HTMLTextAreaElement;

const TEXT_INPUTS = new Set(['text', 'search', 'email', 'url', 'tel', '']);
const SETTLE_MS = 80;

function isTextField(element: Element): element is TextField {
  if (element instanceof HTMLTextAreaElement) return true;
  return element instanceof HTMLInputElement && TEXT_INPUTS.has(element.type);
}

function isEditable(element: HTMLElement): boolean {
  if (isTextField(element)) return !element.readOnly && !element.disabled;
  return element.isContentEditable;
}

function focused(root: Document = document): HTMLElement | null {
  let element = root.activeElement as HTMLElement | null;
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement as HTMLElement;
  return element;
}

export function remember(): Spot | null {
  const element = focused();
  if (!element || !isEditable(element)) return null;
  if (isTextField(element)) {
    const end = element.selectionEnd ?? element.value.length;
    return { element, start: element.selectionStart ?? end, end };
  }
  const selection = window.getSelection();
  return { element, range: selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : undefined };
}

export function selectedText(spot: Spot | null): string {
  if (spot && isTextField(spot.element)) return spot.element.value.slice(spot.start, spot.end);
  return window.getSelection()?.toString() ?? '';
}

function snapshot(element: HTMLElement): string {
  return isTextField(element) ? element.value : (element.textContent ?? '');
}

const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));

function restore(spot: Spot) {
  spot.element.focus({ preventScroll: true });
  if (isTextField(spot.element)) {
    spot.element.setSelectionRange(spot.start ?? null, spot.end ?? null);
  } else if (spot.range) {
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(spot.range);
  }
}

function charBefore(spot: Spot): string {
  if (isTextField(spot.element)) return spot.element.value.charAt((spot.start ?? 0) - 1);
  const range = spot.range;
  if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) return '';
  return (range.startContainer.textContent ?? '').charAt(range.startOffset - 1);
}

/** Adds a space when the text would otherwise run into the word before the cursor. */
export function spaced(before: string, text: string): string {
  return before && !/[\s([{"'“‘\u00a0]/u.test(before) && /^[\p{L}\p{N}]/u.test(text) ? ` ${text}` : text;
}

/**
 * Types the text where the person was, replacing any selection, the way the browser's own
 * typing does so the site's editor, undo and character counters all see it. Editors that ignore
 * that get a paste. If neither works, or nothing was focused, the text goes on the clipboard.
 */
export async function writeAt(spot: Spot | null, text: string): Promise<'written' | 'copied' | 'failed'> {
  if (spot?.element.isConnected) {
    const { element } = spot;
    text = spaced(charBefore(spot), text);
    restore(spot);
    const before = snapshot(element);
    // execCommand is deprecated but remains the one way to type that every editor treats as typing.
    if (document.execCommand('insertText', false, text)) {
      await settle();
      if (snapshot(element) !== before) return 'written';
    }
    if (isTextField(element)) {
      element.setRangeText(text, spot.start ?? element.value.length, spot.end ?? element.value.length, 'end');
      element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      return 'written';
    }
    const data = new DataTransfer();
    data.setData('text/plain', text);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await settle();
    if (snapshot(element) !== before) return 'written';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
