use serde::{Deserialize, Serialize};
use std::path::Path;
use crate::holdkey::HoldKey;
use talkam_core::{AppStyle, Language, Snippet, WriteIn};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub onboarded: bool,
    pub provider: String,
    pub model: String,
    pub base_url: String,
    pub write_in: WriteIn,
    pub words: Vec<String>,
    pub snippets: Vec<Snippet>,
    pub app_styles: Vec<AppStyle>,
    pub styles_by_app: bool,
    /// One key held on its own to talk. The dictate shortcut works as well.
    pub hold_key: HoldKey,
    pub dictate_shortcut: String,
    pub command_shortcut: String,
    pub read_shortcut: String,
    /// The language selected text is read aloud in.
    pub read_in: Language,
    /// Shows words in the overlay while you talk.
    pub live_words: bool,
    pub sounds: bool,
}

impl Default for Settings {
    fn default() -> Self {
        let (dictate, command, read) = if cfg!(target_os = "macos") {
            ("Alt+Space", "Alt+Shift+Space", "Alt+Shift+R")
        } else {
            ("Ctrl+Shift+Space", "Ctrl+Alt+Space", "Ctrl+Alt+R")
        };
        Self {
            onboarded: false,
            provider: "anthropic".into(),
            model: String::new(),
            base_url: String::new(),
            write_in: WriteIn::Spoken,
            words: Vec::new(),
            snippets: Vec::new(),
            app_styles: Vec::new(),
            styles_by_app: true,
            hold_key: HoldKey::default_for_platform(),
            dictate_shortcut: dictate.into(),
            command_shortcut: command.into(),
            read_shortcut: read.into(),
            read_in: Language::Yo,
            live_words: true,
            sounds: true,
        }
    }
}

pub fn load<T: Default + for<'de> Deserialize<'de>>(path: &Path) -> T {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

/// Writes to a temporary file first, so a crash never leaves half a file behind.
pub fn save<T: Serialize>(path: &Path, value: &T) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let temporary = path.with_extension("tmp");
    std::fs::write(&temporary, serde_json::to_vec_pretty(value)?)?;
    std::fs::rename(temporary, path)
}
