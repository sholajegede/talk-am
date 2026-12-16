# Talk Am

Voice typing for Mac and Windows that understands the way Nigerians actually talk, for messages, journals, books and lesson notes. Hold one key in any app, say "abeg send the invoice before four, ẹ jọ̀ọ́ tell Mama say I go call am tonight", let go, and clean text appears where your cursor is.

![How Talk Am works](docs/architecture.png)

![Talk Am: the home screen, the Write space, history and voice notes](docs/screens.png)

Most dictation tools pick one language for each recording, so a sentence that switches from Pidgin to English to Yorùbá loses words or comes out wrong. Talk Am sends your voice to [Plotweaver](https://plotweaver.app), whose speech recognition is built for English, Nigerian Pidgin, Yorùbá, Hausa and Igbo and reports every language it heard. A language model of your choice then writes the message you meant: no "ehm", no false starts, and when you correct yourself ("Tuesday, no, Wednesday") only the correction stays.

Try it at [talk-am.sholajegede.com](https://talk-am.sholajegede.com). It is free and open source. You bring your own keys, so there is no account, no subscription and no Talk Am server between you and the providers.

## What it does

- **Hold one key to talk, in any app.** Hold <kbd>Fn</kbd> on a Mac or the right <kbd>Ctrl</kbd> on Windows. Tap it once instead to talk hands-free, and tap again to stop. Pressed with another key, it is left alone, so your key combinations still work. <kbd>Option</kbd> <kbd>Space</kbd> (<kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Space</kbd> on Windows) works too.
- **A space for long writing.** Journal entries, drafts of books and posts, lesson or sermon notes, and letters. Talk for up to ten minutes at a time and the words go into the document, written for that kind of writing: your own voice in a journal, Yorùbá, Igbo, Hausa and Pidgin lines kept inside English prose in a draft, headings and points in notes. Everything stays on your computer, and you can export it as Markdown or text.
- **Write it in any of five languages.** Keep your mix as you spoke it, or get the message fully in English, Pidgin, Yorùbá, Hausa or Igbo. Plotweaver does the translation.
- **Command mode.** Select text, hold <kbd>Option</kbd> <kbd>Shift</kbd> <kbd>Space</kbd> and say what to do: "make am formal", "shorten this", "translate to Hausa". With nothing selected, it writes what you ask for.
- **Styles per app.** Casual in WhatsApp and Slack, complete sentences in Mail and Notion, exact words in VS Code and the terminal. Choose your own style for any app.
- **Read aloud.** Select any text and press <kbd>Option</kbd> <kbd>Shift</kbd> <kbd>R</kbd> (<kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>R</kbd> on Windows) to hear it in English, Pidgin, Yorùbá, Hausa or Igbo. Plotweaver translates it first when it is written in another language, then reads it in a native voice.
- **Voice notes.** Drop in a voice note someone sent you, WhatsApp's `.opus` files included, and get it as text in the language you choose.
- **Live words.** Your words appear above the listening pill while you talk, from Plotweaver's streaming transcription. If the stream drops, the recording is transcribed in one go instead.
- **Dictionary and snippets.** Names and brands you say often are passed to Plotweaver and spelled your way. Say a snippet's trigger on its own and its saved text is typed, with no model involved.
- **History and stats, on your computer.** Every dictation is searchable. The home screen shows the words you have dictated, the time you have saved and the languages you mix.

## Bring your own keys

| You need | What it does | Where keys go |
| --- | --- | --- |
| A [Plotweaver](https://plotweaver.app) key | Hears you and translates | macOS Keychain or Windows Credential Manager |
| A model, optional | Cleans up what you said and runs command mode | Same place |

For the model, use Anthropic, OpenAI, OpenRouter, Google Gemini, Groq, any OpenAI-compatible server, or a model running on your own computer with Ollama. Pick **No model** to type what Plotweaver heard, with its punctuation and numbers, and still translate. A small, fast model works best, because you wait on every dictation. With Anthropic, Talk Am uses `claude-haiku-5-5` unless you choose another.

Keys go into the system keychain and are only read by the app's Rust side when it calls a provider. The window that shows the interface never sees them.

## Install

Download [`Talk-Am-mac.dmg`](https://github.com/sholajegede/talk-am/releases/latest/download/Talk-Am-mac.dmg), which runs on Apple silicon and Intel Macs with macOS 11 or later, or [`Talk-Am-windows-setup.exe`](https://github.com/sholajegede/talk-am/releases/latest/download/Talk-Am-windows-setup.exe) for 64-bit Windows 10 and 11.

### Opening it the first time

Apple and Microsoft check whether an app is signed by its developer, and Talk Am isn't signed yet. So the first time you open it, your computer says it can't check who made it and asks you to confirm. The warning doesn't mean it found anything wrong, and you only confirm once.

On a Mac:

1. Open Talk Am. When macOS says it can't verify Talk Am, click **Done**.
2. Open **System Settings** and go to **Privacy & Security**.
3. Scroll down to **Security** and click **Open Anyway** next to Talk Am.
4. Enter your Mac password when asked, and Talk Am opens.

On Windows:

1. Run the Talk Am installer you downloaded.
2. When you see **Windows protected your PC**, click **More info**.
3. Click **Run anyway** and finish the install.

If you'd rather not confirm a download, you can read the code here and build the app yourself, as described in [Build it yourself](#build-it-yourself).

On a Mac, Talk Am asks for two permissions: the **microphone**, and **Accessibility**, which lets it type into other apps, read the text you select for command mode and notice when you hold Fn. If pressing Fn opens the emoji picker, set **Press 🌐 key to** to **Do Nothing** in Keyboard settings; Talk Am shows a link to it.

### In Chrome

On a computer where you can't install apps, such as a work laptop, a Chromebook or Linux, use the [Chrome extension](extension) instead. It types into any website with the same shortcuts, languages, command mode and read aloud, and keeps your keys in the browser.

## Build it yourself

You need Node 22, Rust, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```bash
cd desktop
npm install
npm run tauri dev
```

`npm run tauri build` makes the installer for your system.

## How a dictation is written

1. The app records your microphone at 16 kHz while you hold the shortcut and notes which app is in front.
2. Plotweaver transcribes it with `format=smart`, so money, times and dates come back as digits. Your dictionary goes in as `keyterms`.
3. If the whole recording matches a snippet trigger, its text is typed and nothing else runs.
4. For "As I spoke", or when you only spoke the language you asked for, the model cleans the speech without translating it.
5. For English, Plotweaver translates the speech first and the model writes clean English with both in front of it. Plotweaver's translation can slip where the speaker switched languages, and the speech fixes that.
6. For Pidgin, Yorùbá, Hausa or Igbo, Plotweaver translates the clean English into that language.
7. The text is pasted at your cursor and your clipboard is put back as it was.

With live words on, steps 1 and 2 run together: the audio streams to Plotweaver's `/v1/transcriptions/stream` while you talk, and the transcript is ready the moment you let go.

The prompts live in [`web/lib/prompts.json`](web/lib/prompts.json) and are shared by the desktop app, the Chrome extension and the website, so all three write the same way.

## What is in this repo

| Folder | What it is |
| --- | --- |
| [`desktop/core`](desktop/core) | The dictation engine in Rust: Plotweaver transcription (batch and live), translation and speech, the model providers, the prompts, snippets and styles. Tested against mock servers. |
| [`desktop/src-tauri`](desktop/src-tauri) | The Tauri app: microphone, shortcuts, typing at the cursor, the keychain, history and the menu bar. |
| [`desktop/src`](desktop/src) | The app's interface and the small listening pill that shows while you talk. |
| [`extension`](extension) | The Chrome extension: the same engine in TypeScript, typing into any website. |
| [`web`](web) | The website, with a free demo that runs on the site's own keys under a rate limit. |

## Run the website

```bash
cd web
cp .env.example .env.local
npm install
npm run dev
```

Add a Plotweaver key and an Anthropic key to `.env.local`. The demo allows 8 tries an hour per visitor and 400 a day in total; change that with `DEMO_PER_HOUR` and `DEMO_PER_DAY`. On Vercel, add an Upstash Redis database so the counts are shared across instances, and set the project's root directory to `web`.

### Analytics

The site counts visits and downloads anonymously in [Convex](https://convex.dev): no names, no IP addresses, and browsers that send Do Not Track or Global Privacy Control are not counted. Downloads go through `/download/mac` and `/download/windows`, which record the platform, country, city and computer, then send the person to the file on GitHub. Every try of the free demo is logged by the server with the text heard, the text written, the languages, the place and whether it worked, and the page tells visitors this under the demo; the recording itself is not kept. The numbers are on a private page at `/admin`, behind `ADMIN_PASSWORD`. Add `?ref=name` to a link you share, and visits and downloads from it show up under that name.

Run `npx convex dev` in `web` to create the Convex project, then set `INGEST_SECRET` and `ANALYTICS_ADMIN_KEY` in both Convex and Vercel, `ADMIN_PASSWORD` and `CONVEX_DEPLOY_KEY` in Vercel. Without them the site runs and counts nothing.

## Tests

```bash
cd desktop && cargo test --workspace
cd web && npm test
cd extension && npm test
```

## License

MIT
