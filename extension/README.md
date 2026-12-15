# Talk Am for Chrome

Voice typing in any website, for people who mix English, Pidgin, Yorùbá, Hausa and Igbo when they talk. Click into a message box in Gmail, WhatsApp Web, Slack or LinkedIn, hold the shortcut, say what you want to write and let go. The clean text is typed where your cursor is.

![How Talk Am for Chrome works](docs/architecture.png)

It is the [Talk Am desktop app](../README.md) for the browser, for computers where you can't install apps: a work laptop, a Chromebook, Linux. It uses the same prompts and the same steps, so a dictation comes out the same in either one.

## What it does

| Shortcut on a Mac | On Windows, Linux and ChromeOS | What happens |
| --- | --- | --- |
| Hold <kbd>⌥ Option</kbd> <kbd>Space</kbd> | Hold <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Space</kbd> | Talk, then let go to type it. Tap once instead to talk hands-free, and press again to stop. <kbd>Esc</kbd> cancels. |
| Hold <kbd>⌥ Option</kbd> <kbd>Shift</kbd> <kbd>Space</kbd> | Hold <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>Space</kbd> | Command mode. Select text and say what to do with it: "make am formal", "translate this to Hausa". |
| <kbd>⌥ Option</kbd> <kbd>Shift</kbd> <kbd>R</kbd> | <kbd>Ctrl</kbd> <kbd>Alt</kbd> <kbd>R</kbd> | Reads the selected text aloud in the language you pick, translating it first if it is written in another one. Right-clicking a selection works too. |

- **Write it in any of five languages.** Keep your mix as you spoke it, or get the message fully in English, Pidgin, Yorùbá, Hausa or Igbo.
- **A style for each site.** Short and casual in WhatsApp Web, Slack and X, complete sentences in Gmail, Outlook and Notion, exact words on GitHub.
- **Dictionary and snippets.** Names you say often are spelled your way. Say a snippet's trigger on its own and its saved text is typed.

If the Talk Am desktop app is running, it gets these shortcuts first, so use one or the other on the same computer.

## Install

The extension is not in the Chrome Web Store yet. To load it:

1. Download `talk-am-chrome.zip` from the [latest release](https://github.com/sholajegede/talk-am/releases/latest) and unzip it, or build it yourself as shown below.
2. Open `chrome://extensions` and turn on **Developer mode** at the top right.
3. Click **Load unpacked** and choose the unzipped folder, or `extension/dist` if you built it.
4. The settings page opens. Click **Allow microphone**, paste your [Plotweaver](https://plotweaver.app) key, and pick a writing model if you want one.

Websites you had open before installing need a reload before the shortcuts work in them.

## Your keys

You need a Plotweaver key. A model key is optional: Anthropic, OpenAI, OpenRouter, Google Gemini, Groq, any OpenAI-compatible server, or Ollama on your own computer. With **None**, Talk Am types what Plotweaver heard, with its punctuation and numbers.

Keys are saved in the extension's own storage in your Chrome profile. Only the extension's settings page and its background worker read them. The script that runs in each website never does, and websites cannot reach the extension's storage. Your voice goes from your browser straight to Plotweaver, and the transcript to the model you chose.

To use a model on another server, choose **Other OpenAI-compatible** and save its address. Chrome then asks you to let Talk Am reach that server. If Ollama refuses requests from the extension, start it with `OLLAMA_ORIGINS=chrome-extension://*`.

## How it is built

| Part | What it does |
| --- | --- |
| [`src/content.ts`](src/content.ts) | Runs in each website. Watches for the shortcuts, shows the listening pill and types the result where you were. |
| [`src/background.ts`](src/background.ts) | The extension's worker. Holds the keys, runs each dictation and passes messages between the page and the microphone. |
| [`src/offscreen.ts`](src/offscreen.ts) | A hidden extension page that records your microphone at 16 kHz and plays read-aloud audio. Websites never get microphone access. |
| [`src/engine`](src/engine) | Plotweaver, the model providers and the dictation steps, in TypeScript. It follows the desktop app's Rust engine and shares its prompts from [`web/lib/prompts.json`](../web/lib/prompts.json). |

Text is typed with the browser's own typing command, so the site's editor, undo and character counts all treat it as typing. Editors that ignore that get a paste event instead. If there is nowhere to type, the text goes on your clipboard and the pill tells you.

## Build it

You need Node 22.

```bash
cd extension
npm install
npm run build
npm test
```

`npm run build` writes the extension to `dist`. `npm run pack` also zips it as `talk-am-chrome.zip`.

## License

MIT
