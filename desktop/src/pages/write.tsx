import { useCallback, useEffect, useRef, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import { save as saveDialog } from '@tauri-apps/plugin-dialog';
import { api, errorText, WRITE_IN, type Doc, type DocChange, type DocKind, type WriteStatus } from '../api';
import { PageHead, TalkKeys } from '../components/ui';
import { useApp } from '../context';

const KINDS: { kind: DocKind; label: string; detail: string; untitled: string }[] = [
  {
    kind: 'journal',
    label: 'Journal entry',
    detail: 'Talk through your day in the language you think in. Your words stay yours.',
    untitled: 'Untitled entry',
  },
  {
    kind: 'draft',
    label: 'Draft',
    detail: 'Books, stories, poems and posts. Yorùbá, Igbo, Hausa and Pidgin words stay in, spelled right.',
    untitled: 'Untitled draft',
  },
  {
    kind: 'notes',
    label: 'Notes',
    detail: 'Lessons, sermons and announcements, set out under headings and points.',
    untitled: 'Untitled notes',
  },
  {
    kind: 'letter',
    label: 'Letter',
    detail: 'To your parents, your grandparents or anyone, in the language they read.',
    untitled: 'Untitled letter',
  },
];

const SAVE_AFTER_MS = 500;

function kindOf(kind: DocKind) {
  return KINDS.find((k) => k.kind === kind)!;
}

function words(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function when(at: number): string {
  const date = new Date(at);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
}

function titleOf(doc: Doc): string {
  if (doc.title.trim()) return doc.title.trim();
  const line = doc.body.trim().split('\n')[0] ?? '';
  if (!line) return kindOf(doc.kind).untitled;
  return line.length <= 60 ? line : `${line.slice(0, 60).replace(/\s+\S*$/, '')}…`;
}

/** Joins new words onto the text before them the way a person would type them. */
function join(before: string, text: string, kind: DocKind): string {
  if (!before.trim()) return text;
  if (kind === 'notes') return before.endsWith('\n\n') ? text : `${before.endsWith('\n') ? '\n' : '\n\n'}${text}`;
  return /\s$/.test(before) ? text : ` ${text}`;
}

export function Write() {
  const { view } = useApp();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [open, setOpen] = useState<Doc | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => setDocs(await api.documents()), []);

  useEffect(() => {
    void load();
  }, [load]);

  const start = async (kind: DocKind) => {
    try {
      setOpen(await api.createDocument(kind, view.settings.writeIn));
    } catch (e) {
      setError(errorText(e));
    }
  };

  if (open) {
    return (
      <Editor
        key={open.id}
        initial={open}
        onClose={() => {
          setOpen(null);
          void load();
        }}
      />
    );
  }

  return (
    <div className="narrow write">
      <PageHead title="Write">
        Talk for as long as you like and Talk Am writes it out, in any mix of English, Pidgin, Yorùbá, Hausa and Igbo,
        with every tone mark right. Everything you write stays on this computer.
      </PageHead>
      <div className="kinds">
        {KINDS.map((k) => (
          <button key={k.kind} className="kind" onClick={() => void start(k.kind)}>
            <span className="kind-label">{k.label}</span>
            <span className="kind-detail">{k.detail}</span>
          </button>
        ))}
      </div>
      {error && <p className="field-error">{error}</p>}
      {docs.length > 0 && (
        <>
          <h2 className="section-title">Your writing</h2>
          <ul className="docs">
            {docs.map((doc) => (
              <li key={doc.id}>
                <button className="doc" onClick={() => setOpen(doc)}>
                  <span className="doc-title">{titleOf(doc)}</span>
                  <span className="doc-meta">
                    {kindOf(doc.kind).label} · {words(doc.body)} words · {when(doc.updated)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Editor({ initial, onClose }: { initial: Doc; onClose: () => void }) {
  const { view } = useApp();
  const [doc, setDoc] = useState(initial);
  const [status, setStatus] = useState<WriteStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const caret = useRef<[number, number]>([initial.body.length, initial.body.length]);
  const latest = useRef(doc);
  const timer = useRef<number>(0);

  const persist = useCallback((next: Doc) => {
    latest.current = next;
    setDoc(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      api.saveDocument(latest.current).catch((e) => setError(errorText(e)));
    }, SAVE_AFTER_MS);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      void api.saveDocument(latest.current).catch(() => undefined);
      void api.setWriteTarget(null);
    },
    [],
  );

  useEffect(() => {
    void api.setWriteTarget({ id: doc.id, kind: doc.kind, writeIn: doc.writeIn });
  }, [doc.id, doc.kind, doc.writeIn]);

  useEffect(() => {
    const stops = [
      listen<WriteStatus>('write-status', ({ payload }) => {
        setStatus(payload);
        if (payload !== 'error') setError(null);
        if (payload === 'listening') setNote(null);
      }),
      listen<DocChange>('write-change', ({ payload }) => {
        const current = latest.current;
        let body = current.body;
        const [from, to] = caret.current;
        let at = from;
        if (payload.insert) {
          const before = body.slice(0, from);
          const piece = join(before, payload.insert, current.kind);
          body = before + piece + body.slice(to);
          at = from + piece.length;
        }
        let edits = 0;
        for (const { find, with: replacement } of payload.replace) {
          const i = body.lastIndexOf(find);
          if (i < 0) continue;
          body = body.slice(0, i) + replacement + body.slice(i + find.length);
          if (i < at) at = Math.max(i + replacement.length, at - find.length + replacement.length);
          edits += 1;
        }
        caret.current = [at, at];
        persist({ ...current, body, title: payload.title ?? current.title });
        const notes = [
          payload.title && `Title set to “${payload.title}”`,
          edits && `${edits} change${edits > 1 ? 's' : ''} made`,
        ];
        setNote(notes.filter(Boolean).join('. ') || null);
        requestAnimationFrame(() => {
          const area = bodyRef.current;
          if (!area) return;
          area.focus();
          area.setSelectionRange(at, at);
        });
      }),
    ];
    return () => stops.forEach((stop) => void stop.then((off) => off()));
  }, [persist]);

  useEffect(() => {
    const area = bodyRef.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  }, [doc.body]);

  const remember = () => {
    const area = bodyRef.current;
    if (area) caret.current = [area.selectionStart, area.selectionEnd];
  };

  const talk = async () => {
    remember();
    try {
      if (status === 'idle' || status === 'error') {
        window.clearTimeout(timer.current);
        await api.saveDocument(latest.current);
      }
      await api.writeTalk();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const text = () => (doc.title.trim() ? `# ${doc.title.trim()}\n\n${doc.body}` : doc.body);

  const exportFile = async () => {
    const path = await saveDialog({
      defaultPath: `${titleOf(doc).replace(/[\\/:*?"<>|]/g, '')}.md`,
      filters: [
        { name: 'Markdown', extensions: ['md'] },
        { name: 'Text', extensions: ['txt'] },
      ],
    });
    if (!path) return;
    try {
      await api.exportDocument(path, text());
    } catch (e) {
      setError(errorText(e));
    }
  };

  const remove = async () => {
    if (!confirmDelete) return setConfirmDelete(true);
    window.clearTimeout(timer.current);
    await api.deleteDocument(doc.id);
    onClose();
  };

  const kind = kindOf(doc.kind);
  const busy = status === 'listening' || status === 'writing';

  return (
    <div className="editor">
      <div className="editor-bar">
        <button className="text-button muted" onClick={onClose}>
          ← All writing
        </button>
        <span className="editor-kind">{kind.label}</span>
        <span className="editor-actions">
          <button className="text-button muted" onClick={() => void api.copy(text())}>
            Copy
          </button>
          <button className="text-button muted" onClick={() => void exportFile()}>
            Export
          </button>
          <button className="text-button danger" onClick={() => void remove()} onBlur={() => setConfirmDelete(false)}>
            {confirmDelete ? 'Click again to delete' : 'Delete'}
          </button>
        </span>
      </div>

      <div className="editor-lang" role="radiogroup" aria-label="Write it in">
        <span>Write it in</span>
        {WRITE_IN.map((option) => (
          <button
            key={option.code}
            role="radio"
            aria-checked={doc.writeIn === option.code}
            lang={option.code === 'spoken' || option.code === 'en' ? undefined : option.code}
            onClick={() => persist({ ...doc, writeIn: option.code })}
          >
            {option.label}
          </button>
        ))}
      </div>

      <input
        className="editor-title"
        value={doc.title}
        placeholder={kind.untitled}
        onChange={(e) => persist({ ...doc, title: e.target.value })}
      />
      <textarea
        ref={bodyRef}
        className="editor-body"
        value={doc.body}
        placeholder="Press Talk and start speaking, or type here."
        onChange={(e) => persist({ ...doc, body: e.target.value })}
        onSelect={remember}
        onKeyUp={remember}
        onClick={remember}
        onBlur={remember}
      />

      <div className="talk-bar">
        <button className={`talk ${status}`} onClick={() => void talk()} disabled={status === 'writing'}>
          {status === 'listening' ? 'Stop' : status === 'writing' ? 'Writing…' : 'Talk'}
        </button>
        <p>
          {status === 'listening' ? (
            'Listening. Say the title, ask for a change, or just keep talking. Press Stop when you finish.'
          ) : busy ? (
            'Writing it out…'
          ) : note ? (
            note
          ) : (
            <>
              Or hold <TalkKeys settings={view.settings} platform={view.platform} /> while this window is in front.
            </>
          )}
        </p>
        <span className="talk-count">{words(doc.body)} words</span>
      </div>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
