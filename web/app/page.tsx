import { DemoMount } from '@/components/demo-mount';

const GITHUB = 'https://github.com/sholajegede/talk-am';
const RELEASES = `${GITHUB}/releases/latest`;

const FEATURES = [
  {
    title: 'Works wherever you type',
    body: 'WhatsApp, Slack, Gmail, Notion, Word, VS Code. If there is a cursor, you can talk there.',
  },
  {
    title: 'Comes out in the language you need',
    body: 'Talk in your usual mix and get the message as you said it, or written fully in English, Pidgin, Yorùbá, Hausa or Igbo.',
  },
  {
    title: 'Tell it what to do with your text',
    body: 'Select a paragraph, hold the command keys and say "make am formal", "shorten this" or "translate to Hausa".',
  },
  {
    title: 'Writes to suit the app',
    body: 'Casual in chats, complete sentences in email and documents, exact words and numbers in code editors.',
  },
  {
    title: 'Spells your names right',
    body: 'Add the names, streets and brands you say often. Save snippets for account details and replies you send every day.',
  },
  {
    title: 'Keeps your history on your computer',
    body: 'Every dictation, searchable, plus the words you have dictated and the time you have saved. Nothing is stored online.',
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

function Mixed() {
  return (
    <figure className="mixed" aria-label="A sentence that switches between Pidgin, English and Yorùbá">
      <p className="mixed-said">
        <span>ehm</span>{' '}
        <span className="pcm" lang="pcm">
          abeg
        </span>{' '}
        <span className="en">send the invoice before four,</span>{' '}
        <span className="yo" lang="yo">
          ẹ jọ̀ọ́
        </span>{' '}
        <span className="pcm" lang="pcm">
          tell Mama say I go call am tonight
        </span>
      </p>
      <figcaption className="mixed-key">
        <span className="pcm">Pidgin</span>
        <span className="en">English</span>
        <span className="yo">Yorùbá</span>
      </figcaption>
      <p className="mixed-out" lang="yo">
        Abeg, send the invoice before 4pm. Ẹ jọ̀ọ́, tell Mama say I go call am tonight.
      </p>
    </figure>
  );
}

export default function Page() {
  return (
    <div className="site">
      <header className="top">
        <a href="#" className="wordmark" aria-label="Talk Am home">
          Talk <span className="am">Am</span>
        </a>
        <nav className="links">
          <a href="#how">How it works</a>
          <a href="#faq">Questions</a>
          <a href={GITHUB}>GitHub</a>
          <a className="pill-link" href="#download">
            Download
          </a>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <h1>Talk the way you talk.</h1>
          <p className="lede">
            Voice typing for Mac and Windows that understands English, Pidgin, <span lang="yo">Yorùbá</span>, Hausa and
            Igbo in the same sentence. Hold a key in any app, talk, and clean text appears where your cursor is.
          </p>
        </div>
        <DemoMount />
        <div className="hero-cta">
          <div className="cta">
            <a className="button" href={RELEASES}>
              Download for Mac
            </a>
            <a className="button outline" href={RELEASES}>
              Download for Windows
            </a>
          </div>
          <p className="small">Free and open source. No account. You bring your own keys.</p>
        </div>
      </section>

      <section className="band" id="how">
        <div className="band-copy">
          <h2>Most voice typing picks one language and hopes.</h2>
          <p>
            Real conversations in Lagos, Kano and Enugu switch languages mid-sentence. Tools built for English drop the
            words they don&apos;t expect, or make you choose a language before you speak. Talk Am sends your voice to{' '}
            <a href="https://plotweaver.app">Plotweaver</a>, which is built for Nigerian languages and reports every
            language it hears, then a writing model of your choice tidies it into the message you meant.
          </p>
        </div>
        <Mixed />
      </section>

      <section className="features">
        <h2>Everything you do with a keyboard, with your voice.</h2>
        <dl>
          {FEATURES.map((f) => (
            <div key={f.title}>
              <dt>{f.title}</dt>
              <dd>{f.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="keys">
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

      <section className="download" id="download">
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

      <section className="faq" id="faq">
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
