use crate::prompts::prompts;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Style {
    Casual,
    Polished,
    Technical,
    #[default]
    Plain,
    /// For the Write space: a journal entry, kept in the speaker's own words.
    Journal,
    /// For the Write space: a draft of a book, story, poem or article.
    Draft,
    /// For the Write space: lesson, sermon or meeting notes, with headings and points.
    Notes,
    /// For the Write space: a letter to someone.
    Letter,
}

impl Style {
    pub(crate) fn instruction(self) -> Option<&'static str> {
        let styles = &prompts().styles;
        match self {
            Style::Casual => Some(&styles.casual),
            Style::Polished => Some(&styles.polished),
            Style::Technical => Some(&styles.technical),
            Style::Plain => None,
            Style::Journal => Some(&styles.journal),
            Style::Draft => Some(&styles.draft),
            Style::Notes => Some(&styles.notes),
            Style::Letter => Some(&styles.letter),
        }
    }
}

/// A style the person set for one app, matched by name.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppStyle {
    pub app: String,
    pub style: Style,
}

const CHAT: &[&str] = &[
    "whatsapp", "telegram", "slack", "discord", "messages", "signal", "teams", "messenger", "instagram",
];
const WRITING: &[&str] = &["mail", "outlook", "spark", "superhuman", "notion", "word", "pages", "docs", "obsidian", "bear", "linear"];
const CODE: &[&str] = &["code", "cursor", "xcode", "terminal", "iterm", "warp", "zed", "intellij", "webstorm", "pycharm", "android studio", "windsurf", "ghostty"];

/// Picks how to write for the app in front. The person's own choices come first.
pub fn style_for_app(app: Option<&str>, overrides: &[AppStyle]) -> Style {
    let Some(app) = app else { return Style::Plain };
    let name = app.to_lowercase();
    if let Some(chosen) = overrides.iter().find(|o| name == o.app.to_lowercase()) {
        return chosen.style;
    }
    let has = |list: &[&str]| list.iter().any(|known| name.contains(known));
    if has(CODE) {
        Style::Technical
    } else if has(CHAT) {
        Style::Casual
    } else if has(WRITING) {
        Style::Polished
    } else {
        Style::Plain
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_style_by_app() {
        assert_eq!(style_for_app(Some("WhatsApp"), &[]), Style::Casual);
        assert_eq!(style_for_app(Some("Microsoft Outlook"), &[]), Style::Polished);
        assert_eq!(style_for_app(Some("Visual Studio Code"), &[]), Style::Technical);
        assert_eq!(style_for_app(Some("Google Chrome"), &[]), Style::Plain);
        assert_eq!(style_for_app(None, &[]), Style::Plain);
    }

    #[test]
    fn your_choice_wins() {
        let overrides = vec![AppStyle { app: "Slack".into(), style: Style::Polished }];
        assert_eq!(style_for_app(Some("slack"), &overrides), Style::Polished);
    }
}
