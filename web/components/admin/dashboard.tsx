'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';

type Count = { key: string; count: number };

interface Data {
  overview: {
    range: { days: number; hourly: boolean };
    totals: {
      pageviews: number;
      visitors: number;
      sessions: number;
      downloads: number;
      demoUses: number;
      demoWorked: number;
      avgDurationMs: number;
      bounceRate: number;
      returningRate: number;
      downloadRate: number;
    };
    series: { t: number; pageviews: number; visitors: number; downloads: number }[];
    pages: { path: string; views: number; visitors: number; avgTimeMs: number; reachedHalf: number; reachedEnd: number }[];
    sections: { key: string; reads: number; avgDwellMs: number }[];
    clicks: Count[];
    demo: Count[];
    referrers: Count[];
    campaigns: Count[];
    countries: Count[];
    cities: Count[];
    devices: Count[];
    browsers: Count[];
    os: Count[];
    downloads: { platforms: Count[]; countries: Count[]; cities: Count[]; os: Count[]; sources: Count[] };
  };
  live: { id: string; path: string; country: string | null; city: string | null; device: string | null; lastAt: number }[];
  sessions: {
    id: string;
    visitor: string;
    returning: boolean;
    lastAt: number;
    durationMs: number;
    referrer: string;
    campaign: string | null;
    country: string | null;
    city: string | null;
    device: string | null;
    browser: string | null;
    os: string | null;
    journey: { type: string; label: string; at: number }[];
  }[];
  downloads: { id: string; at: number; platform: string; country: string | null; city: string | null; os: string | null; source: string }[];
  demos: {
    id: string;
    at: number;
    visitor: string | null;
    writeIn: string;
    outcome: string;
    languages: string[];
    heard: string | null;
    text: string | null;
    seconds: number | null;
    tookMs: number | null;
    error: string | null;
    country: string | null;
    city: string | null;
    device: string | null;
    browser: string | null;
    os: string | null;
  }[];
  github: { mac: number; windows: number; chrome: number } | null;
}

const RANGES = [
  { days: 1, label: '24 hours' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

const SECTION_NAMES: Record<string, string> = {
  hero: 'Headline',
  demo: 'Examples and live demo',
  who: "Who it's for",
  how: 'How it works',
  app: 'App tour',
  keys: 'Your keys',
  download: 'Download',
  faq: 'Questions',
};

const WRITE_IN_NAMES: Record<string, string> = {
  spoken: 'As spoken',
  en: 'English',
  pcm: 'Pidgin',
  yo: 'Yorùbá',
  ha: 'Hausa',
  ig: 'Igbo',
};

const OUTCOMES: Record<string, string> = {
  written: 'Worked',
  'nothing-heard': 'Nothing heard',
  'too-long': 'Too long',
  limited: 'Hit the limit',
  failed: 'Failed',
};

const PLATFORM_NAMES: Record<string, string> = { mac: 'Mac', windows: 'Windows', chrome: 'Chrome extension' };

const number = new Intl.NumberFormat('en-US');
const pct = (n: number) => `${Math.round(n * 100)}%`;

function duration(ms: number) {
  if (!ms) return '0s';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

function ago(at: number) {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

function country(code: string | null | undefined) {
  if (!code || code === 'Unknown') return 'Unknown';
  try {
    return code.length === 2 ? (regionNames.of(code) ?? code) : code;
  } catch {
    return code;
  }
}

function flag(code: string | null | undefined) {
  if (!code || code.length !== 2) return '';
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** "Lagos, NG" becomes "Lagos, Nigeria". */
function cityLabel(key: string) {
  const [city, code] = key.split(', ');
  return code ? `${city}, ${country(code)}` : key;
}

function Panel({ title, note, children, wide }: { title: string; note?: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={wide ? 'ad-panel wide' : 'ad-panel'}>
      <header>
        <h2>{title}</h2>
        {note && <p>{note}</p>}
      </header>
      {children}
    </section>
  );
}

/** Older click labels ran a card's lines together ("macOSApple silicon…Download .dmg"). Name them, then merge repeats. */
function cleanClicks(rows: Count[]): Count[] {
  const name = (key: string) => {
    if (/^macOS/.test(key) && /Download/.test(key)) return 'Download for macOS';
    if (/^Windows/.test(key) && /Download/.test(key)) return 'Download for Windows';
    return key;
  };
  const merged = new Map<string, number>();
  for (const r of rows) merged.set(name(r.key), (merged.get(name(r.key)) ?? 0) + r.count);
  return [...merged].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

function Bars({ rows, label = (k: string) => k, empty = 'Nothing yet.' }: { rows: Count[]; label?: (key: string) => ReactNode; empty?: string }) {
  if (rows.length === 0) return <p className="ad-empty">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <ol className="ad-bars">
      {rows.map((r) => (
        <li key={r.key} title={`${r.key}: ${number.format(r.count)}`}>
          <span className="ad-bar" style={{ width: `${(r.count / max) * 100}%` }} aria-hidden />
          <span className="ad-bar-label">{label(r.key)}</span>
          <span className="ad-bar-value">{number.format(r.count)}</span>
        </li>
      ))}
    </ol>
  );
}

/** One measure per chart, so there is never a second axis to misread. */
function Trend({
  series,
  field,
  hourly,
  label,
  bars,
}: {
  series: Data['overview']['series'];
  field: 'visitors' | 'downloads';
  hourly: boolean;
  label: string;
  bars?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 180;
  const pad = { top: 12, right: 8, bottom: 24, left: 36 };
  const values = series.map((s) => s[field]);
  const max = Math.max(4, ...values);
  const step = (W - pad.left - pad.right) / Math.max(1, series.length);
  const x = (i: number) => pad.left + step * i + step / 2;
  const y = (v: number) => pad.top + (H - pad.top - pad.bottom) * (1 - v / max);
  const fmt = (t: number) =>
    new Date(t).toLocaleString('en-US', hourly ? { hour: 'numeric' } : { month: 'short', day: 'numeric' });
  const ticks = [0, Math.round(max / 2), max];
  const every = Math.max(1, Math.ceil(series.length / 6));
  const line = series.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(s[field])}`).join(' ');
  const active = hover === null ? null : series[hover];

  return (
    <figure className="ad-trend">
      <figcaption>{label}</figcaption>
      <div className="ad-trend-plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} over time`} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={W - pad.right} y1={y(t)} y2={y(t)} className="ad-grid" />
              <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" className="ad-axis">
                {t}
              </text>
            </g>
          ))}
          {series.map((s, i) =>
            i % every === 0 ? (
              <text key={s.t} x={x(i)} y={H - 6} textAnchor="middle" className="ad-axis">
                {fmt(s.t)}
              </text>
            ) : null,
          )}
          {bars
            ? series.map((s, i) => {
                const top = y(s[field]);
                const h = Math.max(0, H - pad.bottom - top);
                const w = Math.max(2, step - 4);
                return h > 0 ? (
                  <path
                    key={s.t}
                    className="ad-mark"
                    d={`M${x(i) - w / 2},${H - pad.bottom} V${top + Math.min(4, h)} Q${x(i) - w / 2},${top} ${x(i) - w / 2 + Math.min(4, w / 2)},${top} H${x(i) + w / 2 - Math.min(4, w / 2)} Q${x(i) + w / 2},${top} ${x(i) + w / 2},${top + Math.min(4, h)} V${H - pad.bottom} Z`}
                  />
                ) : null;
              })
            : (
              <>
                <path d={`${line} L${x(series.length - 1)},${H - pad.bottom} L${x(0)},${H - pad.bottom} Z`} className="ad-area" />
                <path d={line} className="ad-line" />
              </>
            )}
          {hover !== null && active && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={H - pad.bottom} className="ad-cross" />
              {!bars && <circle cx={x(hover)} cy={y(active[field])} r={4.5} className="ad-dot" />}
            </>
          )}
          {series.map((s, i) => (
            <rect key={s.t} x={x(i) - step / 2} y={0} width={step} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {active && hover !== null && (
          <div className="ad-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
            <strong>{number.format(active[field])}</strong> {label.toLowerCase()}
            <span>
              {new Date(active.t).toLocaleString('en-US', hourly ? { weekday: 'short', hour: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>
          </div>
        )}
      </div>
    </figure>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="ad-stat">
      <p className="ad-stat-label">{label}</p>
      <p className="ad-stat-value">{value}</p>
      {note && <p className="ad-stat-note">{note}</p>}
    </div>
  );
}

export function Dashboard() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/admin/data?days=${days}`, { cache: 'no-store' });
      const body = (await response.json()) as Data & { error?: string };
      if (!response.ok) throw new Error(body.error ?? 'Could not load the numbers.');
      setData(body);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the numbers.');
    }
  }, [days]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const timer = setInterval(load, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load]);

  const o = data?.overview;
  const gh = data?.github;

  return (
    <main className="ad">
      <header className="ad-head">
        <div>
          <p className="ad-mark">
            Talk <span>Am</span> admin
          </p>
          <p className="ad-sub">
            {data ? `${data.live.length} on the site now · updates every 20 seconds` : 'Loading…'}
          </p>
        </div>
        <div className="ad-controls">
          <div className="ad-range" role="radiogroup" aria-label="Time range">
            {RANGES.map((r) => (
              <button key={r.days} role="radio" aria-checked={days === r.days} onClick={() => setDays(r.days)}>
                {r.label}
              </button>
            ))}
          </div>
          <form method="post" action="/api/admin/logout">
            <button className="ad-out" type="submit">
              Sign out
            </button>
          </form>
        </div>
      </header>

      {error && <p className="ad-error">{error}</p>}

      {o && (
        <>
          <div className="ad-stats">
            <Stat label="Visitors" value={number.format(o.totals.visitors)} note={`${pct(o.totals.returningRate)} came back`} />
            <Stat label="Downloads" value={number.format(o.totals.downloads)} note={`${pct(o.totals.downloadRate)} of visitors`} />
            <Stat label="Demo tries" value={number.format(o.totals.demoUses)} note={`${number.format(o.totals.demoWorked)} worked`} />
            <Stat label="Page views" value={number.format(o.totals.pageviews)} />
            <Stat label="Time on site" value={duration(o.totals.avgDurationMs)} note="average visit" />
            <Stat label="Left after one look" value={pct(o.totals.bounceRate)} note="one page, no clicks" />
          </div>

          <div className="ad-grid-2">
            <Panel title="Visitors">
              <Trend series={o.series} field="visitors" hourly={o.range.hourly} label="Visitors" />
            </Panel>
            <Panel title="Downloads">
              <Trend series={o.series} field="downloads" hourly={o.range.hourly} label="Downloads" bars />
            </Panel>
          </div>

          <h2 className="ad-section">Downloads</h2>
          <div className="ad-grid">
            <Panel title="By platform" note="Through the site, in this range">
              <Bars rows={o.downloads.platforms} label={(k) => PLATFORM_NAMES[k] ?? k} />
            </Panel>
            <Panel title="All time on GitHub" note="Includes downloads straight from GitHub">
              {gh ? (
                <Bars
                  rows={[
                    { key: 'mac', count: gh.mac },
                    { key: 'windows', count: gh.windows },
                    { key: 'chrome', count: gh.chrome },
                  ]}
                  label={(k) => PLATFORM_NAMES[k] ?? k}
                />
              ) : (
                <p className="ad-empty">GitHub did not answer. It will on the next refresh.</p>
              )}
            </Panel>
            <Panel title="Where downloads come from" note="Link source or referring site">
              <Bars rows={o.downloads.sources} />
            </Panel>
            <Panel title="Download countries">
              <Bars rows={o.downloads.countries} label={(k) => `${flag(k)} ${country(k)}`} />
            </Panel>
            <Panel title="Download cities">
              <Bars rows={o.downloads.cities} label={cityLabel} />
            </Panel>
            <Panel title="Downloaded on">
              <Bars rows={o.downloads.os} />
            </Panel>
          </div>
          <Panel title="Latest downloads" wide>
            {data.downloads.length === 0 ? (
              <p className="ad-empty">No downloads yet.</p>
            ) : (
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Platform</th>
                    <th>Place</th>
                    <th>Computer</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {data.downloads.map((d) => (
                    <tr key={d.id}>
                      <td>{ago(d.at)}</td>
                      <td>{PLATFORM_NAMES[d.platform] ?? d.platform}</td>
                      <td>
                        {flag(d.country)} {[d.city, country(d.country)].filter(Boolean).join(', ')}
                      </td>
                      <td>{d.os ?? 'Unknown'}</td>
                      <td>{d.source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="Demo tries" note="What people said, what Talk Am wrote, and how it went" wide>
            {data.demos.length === 0 ? (
              <p className="ad-empty">Nobody has tried the demo yet.</p>
            ) : (
              <div className="ad-demos">
                {data.demos.map((d) => (
                  <article key={d.id} className={d.outcome === 'written' ? 'ad-demo' : 'ad-demo miss'}>
                    <header>
                      <span className="ad-demo-result">{OUTCOMES[d.outcome] ?? d.outcome}</span>
                      <span>{ago(d.at)}</span>
                      <span>
                        {flag(d.country)} {[d.city, country(d.country)].filter(Boolean).join(', ')}
                      </span>
                      <span>{[d.device, d.os, d.browser].filter(Boolean).join(' · ')}</span>
                      {d.visitor && <span>{d.visitor}</span>}
                    </header>
                    <dl>
                      <div>
                        <dt>Write it in</dt>
                        <dd>{WRITE_IN_NAMES[d.writeIn] ?? d.writeIn}</dd>
                      </div>
                      {d.languages.length > 0 && (
                        <div>
                          <dt>Heard</dt>
                          <dd>{d.languages.join(' + ')}</dd>
                        </div>
                      )}
                      {d.seconds != null && (
                        <div>
                          <dt>Length</dt>
                          <dd>{Math.round(d.seconds)}s</dd>
                        </div>
                      )}
                      {d.tookMs != null && (
                        <div>
                          <dt>Answer took</dt>
                          <dd>{duration(d.tookMs)}</dd>
                        </div>
                      )}
                    </dl>
                    {d.heard && (
                      <p className="ad-demo-text">
                        <b>What they said</b>
                        {d.heard}
                      </p>
                    )}
                    {d.text && (
                      <p className="ad-demo-text">
                        <b>What Talk Am wrote</b>
                        {d.text}
                      </p>
                    )}
                    {d.error && <p className="ad-demo-text error">{d.error}</p>}
                  </article>
                ))}
              </div>
            )}
          </Panel>

          <h2 className="ad-section">Visitors</h2>
          <div className="ad-grid">
            <Panel title="Where they came from">
              <Bars rows={o.referrers} />
            </Panel>
            <Panel title="Campaign links" note="Links with ?ref= or utm_source">
              <Bars rows={o.campaigns} empty="No campaign links used yet." />
            </Panel>
            <Panel title="Countries">
              <Bars rows={o.countries} label={(k) => `${flag(k)} ${country(k)}`} />
            </Panel>
            <Panel title="Cities">
              <Bars rows={o.cities} label={cityLabel} />
            </Panel>
            <Panel title="Devices">
              <Bars rows={o.devices} />
            </Panel>
            <Panel title="Operating systems">
              <Bars rows={o.os} />
            </Panel>
            <Panel title="Browsers">
              <Bars rows={o.browsers} />
            </Panel>
            <Panel title="Demo languages heard" note="Tries that worked">
              <Bars rows={o.demo} empty="Nobody has tried the demo yet." />
            </Panel>
            <Panel title="What they clicked">
              <Bars rows={cleanClicks(o.clicks)} />
            </Panel>
          </div>

          <div className="ad-grid-2">
            <Panel title="Sections read" note="Seen for at least 2.5 seconds">
              <Bars
                rows={o.sections.map((s) => ({ key: s.key, count: s.reads }))}
                label={(k) => SECTION_NAMES[k] ?? k}
              />
            </Panel>
            <Panel title="Pages">
              {o.pages.length === 0 ? (
                <p className="ad-empty">No page views yet.</p>
              ) : (
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>Views</th>
                      <th>Time</th>
                      <th>Read half</th>
                      <th>Read to end</th>
                    </tr>
                  </thead>
                  <tbody>
                    {o.pages.map((p) => (
                      <tr key={p.path}>
                        <td>{p.path}</td>
                        <td>{number.format(p.views)}</td>
                        <td>{duration(p.avgTimeMs)}</td>
                        <td>{pct(p.reachedHalf)}</td>
                        <td>{pct(p.reachedEnd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          </div>

          <Panel title="Recent visits" note="Click a visit to see what they did" wide>
            {data.sessions.length === 0 ? (
              <p className="ad-empty">No visits yet.</p>
            ) : (
              <ul className="ad-visits">
                {data.sessions.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
                      <span className="ad-who">
                        {s.visitor}
                        {s.returning && <em>returning</em>}
                      </span>
                      <span>
                        {flag(s.country)} {[s.city, country(s.country)].filter(Boolean).join(', ')}
                      </span>
                      <span>{[s.device, s.os, s.browser].filter(Boolean).join(' · ')}</span>
                      <span>{s.campaign ?? s.referrer}</span>
                      <span>{duration(s.durationMs)}</span>
                      <span className="ad-when">{ago(s.lastAt)}</span>
                    </button>
                    {open === s.id && (
                      <ol className="ad-journey">
                        {s.journey.map((j, i) => (
                          <li key={i}>
                            <span className="ad-kind">{j.type === 'section' ? 'read' : j.type}</span>
                            {j.type === 'section' ? (SECTION_NAMES[j.label] ?? j.label) : j.label}
                          </li>
                        ))}
                      </ol>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}
    </main>
  );
}
