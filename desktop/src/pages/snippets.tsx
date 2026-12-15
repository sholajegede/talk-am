import { useState } from 'react';
import { PageHead } from '../components/ui';
import { useApp } from '../context';

export function Snippets() {
  const { view, save } = useApp();
  const [trigger, setTrigger] = useState('');
  const [text, setText] = useState('');
  const snippets = view.settings.snippets;

  return (
    <div className="narrow">
      <PageHead title="Snippets">
        Say a short phrase on its own and Talk Am types the saved text instead, exactly as you wrote it. Good for account
        details, addresses and replies you send every day.
      </PageHead>
      <form
        className="snippet-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!trigger.trim() || !text.trim()) return;
          void save({ snippets: [...snippets.filter((s) => s.trigger !== trigger.trim()), { trigger: trigger.trim(), text }] });
          setTrigger('');
          setText('');
        }}
      >
        <label>
          <span>When I say</span>
          <input value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder="my account details" />
        </label>
        <label>
          <span>Type this</span>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="The text to type" />
        </label>
        <button className="button" disabled={!trigger.trim() || !text.trim()}>
          Save snippet
        </button>
      </form>
      {snippets.length === 0 ? (
        <p className="empty">No snippets yet.</p>
      ) : (
        <ul className="snippets">
          {snippets.map((s) => (
            <li key={s.trigger}>
              <p className="snippet-trigger">“{s.trigger}”</p>
              <p className="snippet-text" lang="yo">
                {s.text}
              </p>
              <button className="text-button danger" onClick={() => void save({ snippets: snippets.filter((x) => x.trigger !== s.trigger) })}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
