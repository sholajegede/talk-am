import { DemoMount } from '@/components/demo-mount';
import { Audiences } from '@/components/landing/audiences';
import { Playback } from '@/components/landing/playback';
import { Steps } from '@/components/landing/steps';
import { Tour } from '@/components/landing/tour';
import { JsonLd } from '@/components/json-ld';
import { SITE } from '@/lib/site';

const GITHUB = 'https://github.com/sholajegede/talk-am';
const MAC_DMG = '/download/mac';
/** Turn on once a release carries the Windows installer. */
const WINDOWS_READY = true;
const WINDOWS_EXE = '/download/windows';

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
    title: 'Read aloud',
    body: 'Select any text and hear it in a Yorùbá, Hausa, Igbo, Pidgin or English voice, translated first when it is written in another language.',
  },
  {
    title: 'Voice notes',
    body: 'Drop in a WhatsApp voice note someone sent you and read it as text, in the language you choose.',
  },
  {
    title: 'Live words',
    body: 'Your words show above the listening pill while you talk, so you know it heard you.',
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
    body: 'Tap Fn once to keep talking without holding it. Tap again to stop.',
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
    q: 'Which API keys do I need?',
    a: 'A Plotweaver key is the one you must have. For writing, use a key from Anthropic, OpenAI, OpenRouter, Gemini or Groq, run a model on your own computer with Ollama, or skip the model and use Plotweaver on its own.',
  },
  {
    q: 'Can I mix languages in one sentence?',
    a: 'Yes, that is the point. Plotweaver hears English, Nigerian Pidgin, Yorùbá, Hausa and Igbo and reports every language it heard in a recording, so a sentence that switches halfway through still comes out whole.',
  },
  {
    q: 'Which key do I hold?',
    a: 'On a Mac, hold Fn, or tap it once to talk hands-free. On Windows, hold the right Ctrl key. Option and Space, or Ctrl, Shift and Space on Windows, work too, and you can change all of them in Settings.',
  },
  {
    q: 'Does it work on my computer?',
    a: 'Yes, on any Mac with macOS 11 or later, Apple silicon or Intel, and on 64-bit Windows 10 and 11.',
  },
  {
    q: 'Why does my computer stop it the first time?',
    a: 'Talk Am isn\'t signed by Apple or Microsoft yet, so your computer can\'t check who made it and asks you to confirm. On a Mac, open System Settings, go to Privacy & Security and click Open Anyway next to Talk Am. On Windows, click More info, then Run anyway. You only do this once.',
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

const STRUCTURED = [
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE.name,
    url: SITE.url,
    description: SITE.description,
    applicationCategory: 'ProductivityApplication',
    operatingSystem: 'macOS 11 or later, Windows 10 and 11 (64-bit), Chrome extension',
    downloadUrl: [`${SITE.url}${MAC_DMG}`, `${SITE.url}${WINDOWS_EXE}`],
    inLanguage: ['en', 'pcm', 'yo', 'ha', 'ig'],
    isAccessibleForFree: true,
    license: 'https://opensource.org/licenses/MIT',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: FEATURES.map((f) => `${f.title}: ${f.body}`),
    author: { '@type': 'Person', ...SITE.author },
    codeRepository: GITHUB,
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  },
];

export default function Page() {
  return (
    <div className="site">
      <JsonLd data={STRUCTURED} />
      <header className="nav">
        <a href="#" className="wordmark" aria-label="Talk Am home">
          Talk <span className="am">Am</span>
        </a>
        <nav className="nav-links">
          <a href="#who">Who it&apos;s for</a>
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

      <section className="hero" data-section="hero">
        <p className="badge">
          <span>New</span> Speech AI by Plotweaver
        </p>
        <h1>
          Talk{' '}
          <span className="h-keys" aria-label="Fn">
            <kbd>fn</kbd>
          </span>{' '}
          the way
          <br />
          you <Wave /> talk.
        </h1>
        <p className="hero-sub">
          Speak in your language and get it written properly. English, Pidgin, <span lang="yo">Yorùbá</span>, Hausa
          and Igbo, even mixed in one sentence, with every tone mark right.
        </p>
        <div className="hero-cta">
          <a className="button" href={MAC_DMG}>
            Download for Mac
          </a>
          {WINDOWS_READY ? (
            <a className="button light" href={WINDOWS_EXE}>
              Download for Windows
            </a>
          ) : (
            <a className="button light" href={GITHUB}>
              View the code
            </a>
          )}
        </div>
        <p className="hero-note">
          Free and open source. No account. You bring your own keys.{' '}
          <a href="#first-open">Your computer will ask you to confirm the first time you open it. Here&apos;s how.</a>
        </p>
      </section>

      <section className="stage" aria-label="See and try Talk Am" data-section="demo">
        <Playback />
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

      <section className="block" id="who">
        <h2>
          Most of us speak our language better than we can type it.
          <br />
          Talk Am writes it for you.
        </h2>
        <Audiences />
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
          <a className="platform" href={MAC_DMG} data-track="Download for macOS">
            <span className="platform-name">macOS</span>
            <span className="platform-detail">Apple silicon and Intel, macOS 11 or later</span>
            <span className="platform-get">Download .dmg</span>
          </a>
          {WINDOWS_READY ? (
            <a className="platform" href={WINDOWS_EXE} data-track="Download for Windows">
              <span className="platform-name">Windows</span>
              <span className="platform-detail">Windows 10 and 11, 64-bit</span>
              <span className="platform-get">Download installer</span>
            </a>
          ) : (
            <div className="platform soon">
              <span className="platform-name">Windows</span>
              <span className="platform-detail">Windows 10 and 11, 64-bit</span>
              <span className="platform-get">Coming soon</span>
            </div>
          )}
        </div>
        <div className="first-open" id="first-open">
          <h3>Opening it the first time</h3>
          <p className="first-open-why">
            Apple and Microsoft check whether an app is signed by its developer, and Talk Am isn&apos;t signed yet. So
            the first time you open it, your computer says it can&apos;t check who made it and asks you to confirm. The
            warning doesn&apos;t mean it found anything wrong. You confirm once, and after that Talk Am opens like any
            other app.
          </p>
          <div className="first-open-grid">
            <div className="first-open-card">
              <h4>On a Mac</h4>
              <ol>
                <li>
                  Open Talk Am. When macOS says it can&apos;t verify Talk Am, click <b className="ui">Done</b>.
                </li>
                <li>
                  Open <b className="ui">System Settings</b> and go to <b className="ui">Privacy &amp; Security</b>.
                </li>
                <li>
                  Scroll down to <b className="ui">Security</b> and click <b className="ui">Open Anyway</b> next to Talk
                  Am.
                </li>
                <li>Enter your Mac password when asked, and Talk Am opens.</li>
              </ol>
            </div>
            <div className="first-open-card">
              <h4>On Windows</h4>
              <ol>
                <li>Run the Talk Am installer you downloaded.</li>
                <li>
                  When you see <b className="ui">Windows protected your PC</b>, click <b className="ui">More info</b>.
                </li>
                <li>
                  Click <b className="ui">Run anyway</b> and finish the install.
                </li>
              </ol>
            </div>
          </div>
          <ul className="first-open-trust">
            <li>
              The code is <a href={GITHUB}>open on GitHub</a>, so you can read every line or build the app yourself.
            </li>
            <li>Your keys stay on your computer, in your Mac&apos;s Keychain or Windows Credential Manager.</li>
            <li>
              Your voice goes straight to Plotweaver and the text to the model provider you chose. Talk Am has no server
              in between.
            </li>
          </ul>
        </div>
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
