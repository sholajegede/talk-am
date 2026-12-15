import { DemoMount } from '@/components/demo-mount';
import { Steps } from '@/components/landing/steps';
import { Tour } from '@/components/landing/tour';

const GITHUB = 'https://github.com/sholajegede/talk-am';
const RELEASES = `${GITHUB}/releases/latest`;

const LANGUAGES = [
  { label: 'English', lang: undefined },
  { label: 'Pidgin', lang: 'pcm' },
  { label: 'Yorùbá', lang: 'yo' },
  { label: 'Hausa', lang: 'ha' },
  { label: 'Igbo', lang: 'ig' },
];

const FEATURES = [
  {
    title: 'Command mode',
    body: 'Select a paragraph, hold the command keys and say "make am formal", "shorten this" or "translate to Hausa".',
    wide: true,
  },
  {
    title: 'Five ways out',
    body: 'Keep your mix as you said it, or get it written fully in English, Pidgin, Yorùbá, Hausa or Igbo.',
  },
  {
    title: 'Snippets',
    body: 'Say "my account details" and the saved text is typed, exactly as you wrote it.',
  },
  {
    title: 'Your dictionary',
    body: 'Names, streets and brands you say often, spelled your way every time.',
  },
  {
    title: 'Hands-free',
    body: 'Tap the shortcut once to keep talking without holding a key. Tap again to stop.',
  },
];

const PROVIDERS = ['Anthropic', 'OpenAI', 'OpenRouter', 'Google Gemini', 'Groq', 'Ollama on your computer', 'Any OpenAI-compatible server'];

const FAQ = [
  {
    q: 'Is it really free?',
    a: 'The app is free and open source under the MIT license. You bring your own Plotweaver key and, if you want the cleanup and command mode, a key for a language model. You pay those providers directly at their prices.',
  },
  {
    q: 'Where does my voice go?',
    a: 'Straight from your computer to Plotweaver, which turns it into text. The text then goes to the model provider you chose. Talk Am has no server of its own in between, and your history stays on your computer.',
  },
  {
    q: 'Which keys do I need?',
    a: 'A Plotweaver key is the one you must have. For writing, use a key from Anthropic, OpenAI, OpenRouter, Gemini or Groq, run a model on your own computer with Ollama, or skip the model and use Plotweaver on its own.',
  },
  {
    q: 'Can I mix languages in one sentence?',
    a: 'Yes, that is the point. Plotweaver hears English, Nigerian Pidgin, Yorùbá, Hausa and Igbo and reports every language it heard in a recording, so a sentence that switches halfway through still comes out whole.',
  },
  {
    q: 'What shortcut do I use?',
    a: 'On a Mac, hold Option and Space to talk, or tap them once to talk hands-free. On Windows, hold Ctrl, Shift and Space. You can change both in Settings.',
  },
];

function Wave() {
  return (
    <span className="h-wave" aria-hidden>
      {[0.45, 0.8, 1, 0.65, 0.9, 0.5].map((h, i) => (
        <i key={i} style={{ height: `${h * 100}%`, animationDelay: `${i * 90}ms` }} />
      ))}
    </span>
  );
}

export default function Page() {
  return (
    <div className="site">
      <header className="nav">
        <a href="#" className="wordmark" aria-label="Talk Am home">
          Talk <span className="am">Am</span>
        </a>
        <nav className="nav-links">
          <a href="#how">How it works</a>
          <a href="#app">The app</a>
          <a href="#keys">Your keys</a>
          <a href="#faq">Questions</a>
        </nav>
        <div className="nav-end">
          <a className="nav-github" href={GITHUB}>
            GitHub
          </a>
          <a className="nav-cta" href="#download">
            Download
          </a>
        </div>
      </header>

      <section className="hero">
        <p className="badge">
          <span>New</span> Speech AI by Plotweaver
        </p>
        <h1>
          Talk{' '}
          <span className="h-keys" aria-label="Option Space">
            <kbd>⌥</kbd>
            <kbd>Space</kbd>
          </span>{' '}
          the way
          <br />
          you <Wave /> talk.
        </h1>
        <p className="hero-sub">
          Voice typing for Mac and Windows that understands English, Pidgin, <span lang="yo">Yorùbá</span>, Hausa and
          Igbo in the same sentence.
        </p>
        <div className="hero-cta">
          <a className="button" href={RELEASES}>
            Download for Mac
          </a>
          <a className="button light" href={RELEASES}>
            Download for Windows
          </a>
        </div>
        <p className="hero-note">Free and open source. No account. You bring your own keys.</p>
      </section>

      <section className="stage" aria-label="Try Talk Am">
        <DemoMount />
      </section>

      <section className="langs" aria-label="Languages">
        <p>Hears the way Nigeria talks, one language or five</p>
        <ul>
          {LANGUAGES.map((l) => (
            <li key={l.label} lang={l.lang}>
              {l.label}
            </li>
          ))}
        </ul>
      </section>

      <section className="block" id="how">
        <h2>
          A sentence in three languages used to break voice typing.
          <br />
          Now it&apos;s one key.
        </h2>
        <Steps />
        <p className="proof">
          Most dictation tools pick one language per recording. Talk Am sends your voice to{' '}
          <a href="https://plotweaver.app">Plotweaver</a>, which is built for Nigerian languages and reports every
          language it heard, then a writing model of your choice tidies it into the message you meant.
        </p>
      </section>

      <section className="block" id="app">
        <h2>Lives in your menu bar. Works in every app.</h2>
        <Tour />
      </section>

      <section className="block">
        <h2>Everything you do with a keyboard, with your voice.</h2>
        <div className="bento">
          {FEATURES.map((f) => (
            <article key={f.title} className={f.wide ? 'tile wide' : 'tile'}>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="keys" id="keys">
        <div>
          <h2>Your keys, your bill.</h2>
          <p>
            No subscription and no account. Talk Am keeps your keys in your Mac&apos;s Keychain or Windows Credential
            Manager and talks to the providers directly. Use whichever model you already pay for, or run one on your own
            computer.
          </p>
        </div>
        <ul>
          <li className="pw">Plotweaver hears you</li>
          {PROVIDERS.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </section>

      <section className="block" id="download">
        <h2>Get Talk Am.</h2>
        <div className="download-grid">
          <a className="platform" href={RELEASES}>
            <span className="platform-name">macOS</span>
            <span className="platform-detail">Apple silicon and Intel, macOS 11 or later</span>
          </a>
          <a className="platform" href={RELEASES}>
            <span className="platform-name">Windows</span>
            <span className="platform-detail">Windows 10 and 11, 64-bit</span>
          </a>
        </div>
        <p className="first-open">
          The first time you open it: on a Mac, right-click Talk Am in Applications and choose Open. On Windows, if
          SmartScreen appears, choose More info, then Run anyway.
        </p>
      </section>

      <section className="block faq" id="faq">
        <h2>Questions</h2>
        {FAQ.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>

      <footer className="foot">
        <p>
          Talk Am is open source under the MIT license. Speech recognition and translation by{' '}
          <a href="https://plotweaver.app">Plotweaver</a>.
        </p>
        <a href={GITHUB}>Source on GitHub</a>
      </footer>
    </div>
  );
}
