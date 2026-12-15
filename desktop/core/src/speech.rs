use crate::plotweaver::chunks;
use crate::{Language, Plotweaver, Result};

const SPEECH_CHUNK: usize = 300;

/// Up to this many characters are read aloud at once.
pub const READ_LIMIT: usize = 2000;

/// Guesses the language of written text from letters only some languages use. Text with none
/// of them is treated as English; Pidgin is written with English letters and reads fine as it.
pub fn guess_language(text: &str) -> Language {
    let has = |letters: &str| text.chars().any(|c| letters.contains(c.to_lowercase().next().unwrap_or(c)));
    if has("ɓɗƙƴ") {
        Language::Ha
    } else if has("ịụṅ") {
        Language::Ig
    } else if has("ẹọṣ") {
        Language::Yo
    } else {
        Language::En
    }
}

/// Reads text aloud in a language, translating it with Plotweaver first when it is written in
/// another one. Hands over one WAV clip per sentence group as soon as each is ready, so
/// playback starts before the whole text is voiced.
pub async fn read_aloud(
    text: &str,
    into: Language,
    plotweaver: &Plotweaver,
    mut on_clip: impl FnMut(Vec<u8>),
) -> Result<()> {
    let text: String = text.chars().take(READ_LIMIT).collect();
    let source = guess_language(&text);
    let script = if source == into { text } else { plotweaver.translate(&text, source, into).await? };
    for chunk in chunks(&script, SPEECH_CHUNK) {
        on_clip(plotweaver.speak_chunk(&chunk, into).await?);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guesses_from_letters() {
        assert_eq!(guess_language("Ẹ kú àárọ̀"), Language::Yo);
        assert_eq!(guess_language("Ina ƙaunar ka"), Language::Ha);
        assert_eq!(guess_language("Kedụ ka ị mere"), Language::Ig);
        assert_eq!(guess_language("Abeg send am"), Language::En);
    }
}
