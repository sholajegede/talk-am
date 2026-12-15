import { useState } from 'react';
import { errorText } from '../api';

/**
 * Takes a key once and sends it to the keychain. The saved key is never shown again;
 * the field only says whether one is saved.
 */
export function KeyField({
  saved,
  placeholder,
  onSave,
}: {
  saved: boolean;
  placeholder: string;
  onSave: (value: string) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(!saved);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (next: string) => {
    setBusy(true);
    setError(null);
    try {
      await onSave(next);
      setValue('');
      setEditing(next === '');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (saved && !editing) {
    return (
      <div className="key-saved">
        <span className="key-dot" aria-hidden />
        <span>Saved in your keychain</span>
        <button className="text-button" onClick={() => setEditing(true)}>
          Replace
        </button>
        <button className="text-button danger" onClick={() => void save('')}>
          Remove
        </button>
      </div>
    );
  }

  return (
    <form
      className="key-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (value.trim()) void save(value);
      }}
    >
      <input
        type="password"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <button className="button" disabled={busy || !value.trim()}>
        Save key
      </button>
      {saved && (
        <button type="button" className="text-button" onClick={() => setEditing(false)}>
          Cancel
        </button>
      )}
      {error && <p className="field-error">{error}</p>}
    </form>
  );
}
