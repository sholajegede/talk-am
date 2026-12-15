import { holdKeyLabel, type Settings } from '../api';
import { keycaps } from '../keys';

export function Keycaps({
  shortcut,
  platform,
  size = 'md',
}: {
  shortcut: string;
  platform: string;
  size?: 'md' | 'lg';
}) {
  return (
    <span className={`keycaps ${size}`} aria-label={shortcut.replaceAll('+', ' ')}>
      {keycaps(shortcut, platform).map((key, i) => (
        <kbd key={`${key}-${i}`} className={key.length > 2 ? 'wide' : undefined}>
          {key}
        </kbd>
      ))}
    </span>
  );
}

/** The keys to hold to talk: the single hold key when one is set, otherwise the shortcut. */
export function TalkKeys({
  settings,
  platform,
  size = 'md',
}: {
  settings: Settings;
  platform: string;
  size?: 'md' | 'lg';
}) {
  const single = holdKeyLabel(settings.holdKey, platform);
  if (!single) return <Keycaps shortcut={settings.dictateShortcut} platform={platform} size={size} />;
  return (
    <span className={`keycaps ${size}`} aria-label={single}>
      <kbd className="wide">{single}</kbd>
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="toggle"
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}

export function Row({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="row">
      <div className="row-text">
        <p className="row-title">{title}</p>
        {detail && <p className="row-detail">{detail}</p>}
      </div>
      <div className="row-control">{children}</div>
    </div>
  );
}
