import { useState } from 'react';
import { PageHead } from '../components/ui';
import { useApp } from '../context';

export function Dictionary() {
  const { view, save } = useApp();
  const [word, setWord] = useState('');
  const words = view.settings.words;

  const add = () => {
    const next = word
      .split(',')
      .map((w) => w.trim())
      .filter((w) => w && !words.includes(w));
    if (next.length) void save({ words: [...words, ...next] });
    setWord('');
  };

  return (
    <div className="narrow">
      <PageHead title="Dictionary">
        Names, places, brands and words Talk Am should always spell your way. Plotweaver listens out for them, and the
        writing keeps your spelling.
      </PageHead>
      <form
        className="add-row"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Adaeze, Ọ̀ṣun, Paystack" />
        <button className="button" disabled={!word.trim()}>
          Add
        </button>
      </form>
      {words.length === 0 ? (
        <p className="empty">No words yet. Add the names you say often, like your colleagues, your street or your shop.</p>
      ) : (
        <ul className="chips">
          {words.map((w) => (
            <li key={w} lang="yo">
              {w}
              <button aria-label={`Remove ${w}`} onClick={() => void save({ words: words.filter((x) => x !== w) })}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
