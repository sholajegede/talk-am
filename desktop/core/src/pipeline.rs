use crate::languages::label_for;
use crate::prompts::prompts;
use crate::{match_snippet, Error, Language, Model, Plotweaver, Result, Snippet, Style, Transcript, WriteIn};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

pub struct DictationInput {
    pub wav: Vec<u8>,
    /// A transcript already made, such as by live transcription. Skips transcribing `wav`.
    pub heard: Option<Transcript>,
    pub write_in: WriteIn,
    pub words: Vec<String>,
    pub snippets: Vec<Snippet>,
    pub style: Style,
}

#[derive(Debug, Clone, Serialize)]
pub struct Dictation {
    pub text: String,
    pub heard: String,
    pub languages: Vec<String>,
    pub write_in: WriteIn,
    pub style: Style,
    /// The trigger, when the speech was a snippet.
    pub snippet: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Command {
    pub text: String,
    pub instruction: String,
    pub languages: Vec<String>,
}

fn heard_line(languages: &[String]) -> String {
    let labels: Vec<String> = languages.iter().map(|c| label_for(c)).collect();
    format!("Languages heard: {}", if labels.is_empty() { "not reported".into() } else { labels.join(", ") })
}

fn system(parts: &[Option<&str>], words: &[String]) -> String {
    let mut out: Vec<String> = parts.iter().flatten().map(|p| p.to_string()).collect();
    let words: Vec<&str> = words.iter().map(|w| w.trim()).filter(|w| !w.is_empty()).collect();
    if !words.is_empty() {
        out.push(format!("{} {}.", prompts().spelling, words.join(", ")));
    }
    out.join("\n\n")
}

/// Plotweaver hears the speech, mixed languages and all, and the model writes what was meant.
/// For another language, Plotweaver translates: into English as a guide for the model, and
/// from clean English into the Nigerian language asked for.
pub async fn dictate(input: DictationInput, plotweaver: &Plotweaver, model: &Model) -> Result<Dictation> {
    let heard = match input.heard {
        Some(heard) if !heard.text.is_empty() => heard,
        _ => plotweaver.transcribe(input.wav, &input.words).await?,
    };
    if heard.text.is_empty() {
        return Err(Error::NothingHeard);
    }
    let done = |text: String, snippet: Option<String>| Dictation {
        text,
        heard: heard.text.clone(),
        languages: heard.languages.clone(),
        write_in: input.write_in,
        style: input.style,
        snippet,
    };
    if let Some(snippet) = match_snippet(&heard.text, &input.snippets) {
        return Ok(done(snippet.text.clone(), Some(snippet.trigger.clone())));
    }

    let p = prompts();
    let style = input.style.instruction();
    let speech = format!("{}\n\n<speech>\n{}\n</speech>", heard_line(&heard.languages), heard.text);
    let only = (heard.languages.len() == 1).then(|| heard.languages[0].as_str());

    let tidy = || async {
        if model.is_none() {
            return Ok(heard.text.clone());
        }
        model.complete(&system(&[Some(&p.rules), Some(&p.keep_mix), style], &input.words), &speech).await
    };

    let english = || async {
        if only == Some("en") {
            return tidy().await;
        }
        let main = heard.main.as_deref().and_then(Language::from_code).filter(|l| *l != Language::En);
        let translation = match main {
            Some(source) => plotweaver.translate(&heard.text, source, Language::En).await.ok(),
            None => None,
        };
        if model.is_none() {
            return Ok(translation.unwrap_or_else(|| heard.text.clone()));
        }
        let prompt = match &translation {
            Some(t) => format!("{speech}\n\n<machine_translation>\n{t}\n</machine_translation>\n\n{}", p.guide),
            None => speech.clone(),
        };
        model.complete(&system(&[Some(&p.rules), Some(&p.english), style], &input.words), &prompt).await
    };

    let text = match input.write_in.language() {
        None => tidy().await?,
        Some(target) if only == Some(target.code()) => tidy().await?,
        Some(Language::En) => english().await?,
        Some(target) => plotweaver.translate(&english().await?, Language::En, target).await?,
    };
    Ok(done(text, None))
}

#[derive(Deserialize)]
struct CommandReply {
    translate_from: Option<String>,
    translate_to: Option<String>,
    text: Option<String>,
}

fn json_in<T: DeserializeOwned>(reply: &str) -> Option<T> {
    let start = reply.find('{')?;
    let end = reply.rfind('}')?;
    serde_json::from_str(&reply[start..=end]).ok()
}

/// Applies a spoken instruction to the selected text, or writes what the instruction asks for.
/// Translations into Nigerian languages go to Plotweaver.
pub async fn command(
    wav: Vec<u8>,
    heard: Option<Transcript>,
    selection: Option<String>,
    words: &[String],
    plotweaver: &Plotweaver,
    model: &Model,
) -> Result<Command> {
    if model.is_none() {
        return Err(Error::Model {
            provider: "Command mode".into(),
            message: "it needs a model. Choose one in Settings.".into(),
        });
    }
    let heard = match heard {
        Some(heard) if !heard.text.is_empty() => heard,
        _ => plotweaver.transcribe(wav, words).await?,
    };
    if heard.text.is_empty() {
        return Err(Error::NothingHeard);
    }
    let selected = selection.filter(|s| !s.trim().is_empty());
    let prompt = match &selected {
        Some(text) => format!("Instruction: {}\n\n<selected_text>\n{text}\n</selected_text>", heard.text),
        None => format!("Instruction: {}\n\nNothing is selected.", heard.text),
    };
    let reply = model.complete(&system(&[Some(&prompts().command)], words), &prompt).await?;

    let text = match json_in::<CommandReply>(&reply) {
        Some(CommandReply { translate_to: Some(to), translate_from, .. }) if selected.is_some() => {
            let target = Language::from_code(&to);
            let source = translate_from.as_deref().and_then(Language::from_code).unwrap_or(Language::En);
            match target {
                Some(target) => plotweaver.translate(selected.as_deref().unwrap_or_default(), source, target).await?,
                None => reply,
            }
        }
        Some(CommandReply { text: Some(text), .. }) if !text.trim().is_empty() => text.trim().to_owned(),
        _ => reply,
    };
    Ok(Command { text, instruction: heard.text, languages: heard.languages })
}

/// How much of a document goes to the model with each dictation.
const CONTEXT_CHARS: usize = 6000;

pub struct DocumentInput {
    pub wav: Vec<u8>,
    pub heard: Option<Transcript>,
    pub write_in: WriteIn,
    pub words: Vec<String>,
    pub snippets: Vec<Snippet>,
    pub style: Style,
    pub title: String,
    /// The document as it is now, for context and for edits.
    pub body: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Replacement {
    pub find: String,
    pub with: String,
}

/// What one dictation does to a document: name it, add to it, change what is there, or all three.
#[derive(Debug, Clone, Serialize)]
pub struct DocumentChange {
    pub title: Option<String>,
    pub insert: String,
    pub replace: Vec<Replacement>,
    pub heard: String,
    pub languages: Vec<String>,
}

#[derive(Deserialize)]
struct DocumentReply {
    title: Option<String>,
    insert: Option<String>,
    replace: Option<Vec<Replacement>>,
}

fn tail(text: &str, max: usize) -> &str {
    let count = text.chars().count();
    if count <= max {
        return text;
    }
    let start = text.char_indices().nth(count - max).map_or(0, |(i, _)| i);
    &text[start..]
}

/// Writes speech into a document with the document in view, so the model can tell a title or
/// an edit from content, keep names consistent and continue where the writing left off.
/// Without a model it adds the words as heard.
pub async fn write_document(input: DocumentInput, plotweaver: &Plotweaver, model: &Model) -> Result<DocumentChange> {
    let heard = match input.heard {
        Some(heard) if !heard.text.is_empty() => heard,
        _ => plotweaver.transcribe(input.wav, &input.words).await?,
    };
    if heard.text.is_empty() {
        return Err(Error::NothingHeard);
    }
    let change = |title: Option<String>, insert: String, replace: Vec<Replacement>| DocumentChange {
        title,
        insert,
        replace,
        heard: heard.text.clone(),
        languages: heard.languages.clone(),
    };
    if let Some(snippet) = match_snippet(&heard.text, &input.snippets) {
        return Ok(change(None, snippet.text.clone(), Vec::new()));
    }
    if model.is_none() {
        let dictation = DictationInput {
            wav: Vec::new(),
            heard: Some(heard.clone()),
            write_in: input.write_in,
            words: input.words,
            snippets: Vec::new(),
            style: input.style,
        };
        let text = dictate(dictation, plotweaver, model).await?.text;
        return Ok(change(None, text, Vec::new()));
    }

    let p = prompts();
    let only = (heard.languages.len() == 1).then(|| heard.languages[0].as_str());
    let target = input.write_in.language().filter(|l| only != Some(l.code()));
    let (language, translate_to) = match target {
        None => (&p.keep_mix, None),
        Some(Language::En) => (&p.english, None),
        Some(other) => (&p.english, Some(other)),
    };
    let guide = match (target.is_some(), heard.main.as_deref().and_then(Language::from_code)) {
        (true, Some(source)) if source != Language::En => plotweaver.translate(&heard.text, source, Language::En).await.ok(),
        _ => None,
    };

    let title = input.title.trim();
    let mut prompt = format!(
        "<document_title>{}</document_title>\n\n<document>\n{}\n</document>\n\n{}\n\n<speech>\n{}\n</speech>",
        if title.is_empty() { "none yet" } else { title },
        tail(&input.body, CONTEXT_CHARS),
        heard_line(&heard.languages),
        heard.text,
    );
    if let Some(guide) = &guide {
        prompt.push_str(&format!("\n\n<machine_translation>\n{guide}\n</machine_translation>\n\n{}", p.guide));
    }
    let instructions = system(&[Some(&p.rules), Some(language), input.style.instruction(), Some(&p.document)], &input.words);
    let reply = model.complete(&instructions, &prompt).await?;

    let (title, insert, replace) = match json_in::<DocumentReply>(&reply) {
        Some(parsed) => (
            parsed.title.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty()),
            parsed.insert.unwrap_or_default().trim().to_owned(),
            parsed
                .replace
                .unwrap_or_default()
                .into_iter()
                .filter(|r| !r.find.is_empty() && input.body.contains(&r.find))
                .collect(),
        ),
        None => (None, reply.trim().to_owned(), Vec::new()),
    };
    let insert = match translate_to {
        Some(language) if !insert.is_empty() => plotweaver.translate(&insert, Language::En, language).await?,
        _ => insert,
    };
    Ok(change(title, insert, replace))
}
