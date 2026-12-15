use crate::{Error, Language, Result};
use reqwest::multipart::{Form, Part};
use serde::Deserialize;
use std::time::Duration;

pub(crate) const BASE_URL: &str = "https://api.plotweaver.app/v1";
const MAX_KEYTERMS: usize = 20;
const TRANSLATION_CHUNK: usize = 1500;

#[derive(Debug, Clone, PartialEq)]
pub struct Transcript {
    pub text: String,
    /// The language most of the speech is in.
    pub main: Option<String>,
    /// Every language heard, in the order first heard. More than one means mixed speech.
    pub languages: Vec<String>,
}

#[derive(Clone)]
pub struct Plotweaver {
    client: reqwest::Client,
    key: String,
    base_url: String,
}

#[derive(Deserialize)]
struct TranscriptionBody {
    text: String,
    detected_language: Option<String>,
    languages_detected: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct TranslationBody {
    translated_text: Option<String>,
}

impl Plotweaver {
    pub fn new(key: impl Into<String>) -> Result<Self> {
        Self::with_base_url(key, BASE_URL)
    }

    pub fn with_base_url(key: impl Into<String>, base_url: impl Into<String>) -> Result<Self> {
        let key = key.into();
        if key.trim().is_empty() {
            return Err(Error::NoPlotweaverKey);
        }
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(|_| Error::Network("Plotweaver".into()))?;
        Ok(Self { client, key: key.trim().to_owned(), base_url: base_url.into() })
    }

    pub async fn transcribe(&self, wav: Vec<u8>, keyterms: &[String]) -> Result<Transcript> {
        self.transcribe_file(wav, "speech.wav", keyterms).await
    }

    /// Transcribes an audio file such as a WhatsApp voice note. Plotweaver takes wav, mp3, m4a,
    /// ogg and flac up to 25 MB; WhatsApp's .opus notes are Ogg files and go up as .ogg.
    pub async fn transcribe_file(&self, audio: Vec<u8>, file_name: &str, keyterms: &[String]) -> Result<Transcript> {
        let (name, mime) = audio_type(file_name);
        let audio = Part::bytes(audio).file_name(name).mime_str(mime).expect("valid mime");
        let mut form = Form::new()
            .part("file", audio)
            .text("response_format", "json")
            .text("format", "smart");
        let terms: Vec<&String> = keyterms.iter().filter(|t| !t.trim().is_empty()).take(MAX_KEYTERMS).collect();
        if !terms.is_empty() {
            form = form.text("keyterms", serde_json::to_string(&terms).expect("strings serialize"));
        }

        let response = self
            .client
            .post(format!("{}/transcriptions", self.base_url))
            .header("X-API-Key", &self.key)
            .multipart(form)
            .send()
            .await
            .map_err(|_| Error::Network("Plotweaver".into()))?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(|_| Error::Network("Plotweaver".into()))?;
        if !(200..300).contains(&status) {
            return Err(Error::Plotweaver(Error::from_status(status, &body)));
        }
        let parsed: TranscriptionBody =
            serde_json::from_str(&body).map_err(|_| Error::Plotweaver("unexpected reply".into()))?;
        let mut languages = parsed.languages_detected.unwrap_or_default();
        let main = parsed.detected_language.or_else(|| languages.first().cloned());
        if languages.is_empty() {
            languages.extend(main.clone());
        }
        Ok(Transcript { text: parsed.text.trim().to_owned(), main, languages })
    }

    /// Voices one piece of text as a WAV clip.
    pub async fn speak_chunk(&self, text: &str, language: Language) -> Result<Vec<u8>> {
        let response = self
            .client
            .post(format!("{}/speech", self.base_url))
            .header("X-API-Key", &self.key)
            .json(&serde_json::json!({ "text": text, "language": language.code(), "normalize": true }))
            .send()
            .await
            .map_err(|_| Error::Network("Plotweaver".into()))?;
        let status = response.status().as_u16();
        let body = response.bytes().await.map_err(|_| Error::Network("Plotweaver".into()))?;
        if !(200..300).contains(&status) {
            return Err(Error::Plotweaver(Error::from_status(status, &String::from_utf8_lossy(&body))));
        }
        Ok(body.to_vec())
    }

    pub(crate) fn key(&self) -> &str {
        &self.key
    }

    pub(crate) fn base_url(&self) -> &str {
        &self.base_url
    }

    pub async fn translate(&self, text: &str, source: Language, target: Language) -> Result<String> {
        if source == target {
            return Ok(text.to_owned());
        }
        let mut parts = Vec::new();
        for chunk in chunks(text, TRANSLATION_CHUNK) {
            parts.push(self.translate_chunk(&chunk, source, target).await?);
        }
        Ok(parts.join(" "))
    }

    async fn translate_chunk(&self, text: &str, source: Language, target: Language) -> Result<String> {
        let response = self
            .client
            .post(format!("{}/translations", self.base_url))
            .header("X-API-Key", &self.key)
            .json(&serde_json::json!({
                "text": text,
                "source_language": source.code(),
                "target_language": target.code(),
            }))
            .send()
            .await
            .map_err(|_| Error::Network("Plotweaver".into()))?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(|_| Error::Network("Plotweaver".into()))?;
        if !(200..300).contains(&status) {
            return Err(Error::Plotweaver(Error::from_status(status, &body)));
        }
        serde_json::from_str::<TranslationBody>(&body)
            .ok()
            .and_then(|b| b.translated_text)
            .ok_or_else(|| Error::Plotweaver("no translation returned".into()))
    }
}

fn audio_type(file_name: &str) -> (String, &'static str) {
    let lower = file_name.to_lowercase();
    let extension = lower.rsplit('.').next().unwrap_or("");
    match extension {
        "mp3" => (file_name.to_owned(), "audio/mpeg"),
        "m4a" | "mp4" | "aac" => (file_name.to_owned(), "audio/mp4"),
        "flac" => (file_name.to_owned(), "audio/flac"),
        "ogg" | "oga" => (file_name.to_owned(), "audio/ogg"),
        "opus" => (format!("{}.ogg", lower.trim_end_matches(".opus")), "audio/ogg"),
        _ => ("speech.wav".to_owned(), "audio/wav"),
    }
}

/// Splits at sentence ends so each translation request gets whole sentences.
pub(crate) fn chunks(text: &str, max: usize) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    let mut sentence = String::new();
    let flush_sentence = |sentence: &mut String, current: &mut String, out: &mut Vec<String>| {
        if !current.is_empty() && current.chars().count() + sentence.chars().count() > max {
            out.push(current.trim().to_owned());
            current.clear();
        }
        current.push_str(sentence);
        sentence.clear();
    };
    for c in text.chars() {
        sentence.push(c);
        if matches!(c, '.' | '!' | '?') {
            flush_sentence(&mut sentence, &mut current, &mut out);
        }
    }
    flush_sentence(&mut sentence, &mut current, &mut out);
    if !current.trim().is_empty() {
        out.push(current.trim().to_owned());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::chunks;

    #[test]
    fn keeps_sentences_whole() {
        assert_eq!(chunks("One two. Three four. Five.", 12), vec!["One two.", "Three four.", "Five."]);
        assert_eq!(chunks("short", 100), vec!["short"]);
    }
}
