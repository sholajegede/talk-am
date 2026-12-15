import { useState } from 'react';
import type { Style } from '../api';
import { PageHead, Row, Toggle } from '../components/ui';
import { useApp } from '../context';

const STYLES: { id: Style; label: string; detail: string; apps: string }[] = [
  { id: 'casual', label: 'Casual', detail: 'Short and conversational, the way people text.', apps: 'WhatsApp, Telegram, Slack, Discord, Teams, Messages' },
  { id: 'polished', label: 'Polished', detail: 'Complete sentences and clear paragraphs.', apps: 'Mail, Outlook, Gmail apps, Notion, Word, Pages' },
  { id: 'technical', label: 'Technical', detail: 'Commands, file names and numbers kept exactly.', apps: 'VS Code, Cursor, Xcode, Terminal, Warp, Zed' },
  { id: 'plain', label: 'As said', detail: 'Cleaned up, nothing else changed.', apps: 'Everything else, including browsers' },
];

export function Styles() {
  const { view, save } = useApp();
  const [app, setApp] = useState('');
  const [style, setStyle] = useState<Style>('casual');
  const { stylesByApp, appStyles } = view.settings;

  return (
    <div className="narrow">
      <PageHead title="Styles">
        The same words fit differently in a WhatsApp chat and an email to a client. Talk Am checks which app you are in
        and writes to suit it.
      </PageHead>
      <Row title="Match the app I'm in" detail="Turn this off to always write the way you spoke.">
        <Toggle checked={stylesByApp} onChange={(value) => void save({ stylesByApp: value })} label="Match the app I'm in" />
      </Row>

      <div className={stylesByApp ? 'style-grid' : 'style-grid off'}>
        {STYLES.map((s) => (
          <article key={s.id} className="style-card">
            <h3>{s.label}</h3>
            <p>{s.detail}</p>
            <p className="style-apps">{s.apps}</p>
          </article>
        ))}
      </div>

      <h2 className="sub-head">Your choices</h2>
      <p className="row-detail">Pick a style for an app by the name it shows in your menu bar or taskbar.</p>
      <form
        className="add-row"
        onSubmit={(event) => {
          event.preventDefault();
          if (!app.trim()) return;
          void save({ appStyles: [...appStyles.filter((a) => a.app.toLowerCase() !== app.trim().toLowerCase()), { app: app.trim(), style }] });
          setApp('');
        }}
      >
        <input value={app} onChange={(e) => setApp(e.target.value)} placeholder="App name, like Slack" />
        <select value={style} onChange={(e) => setStyle(e.target.value as Style)}>
          {STYLES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <button className="button" disabled={!app.trim()}>
          Add
        </button>
      </form>
      {appStyles.length > 0 && (
        <ul className="app-styles">
          {appStyles.map((a) => (
            <li key={a.app}>
              <span>{a.app}</span>
              <span className="tag">{STYLES.find((s) => s.id === a.style)?.label}</span>
              <button className="text-button danger" onClick={() => void save({ appStyles: appStyles.filter((x) => x.app !== a.app) })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
