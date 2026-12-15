use crate::languages::label_for;
use crate::prompts::prompts;
use crate::{match_snippet, Error, Language, Model, Plotweaver, Result, Snippet, Style, Transcript, WriteIn};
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

fn parse_reply(reply: &str) -> Option<CommandReply> {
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

    let text = match parse_reply(&reply) {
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
