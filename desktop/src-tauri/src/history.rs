use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_ENTRIES: usize = 2000;
/// An average typing speed, used to estimate the time Talk Am saved.
const TYPING_WPM: f64 = 40.0;
const DAY_MS: u64 = 86_400_000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Dictation,
    Command,
    Snippet,
    #[serde(rename = "voicenote")]
    VoiceNote,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: u64,
    pub at: u64,
    pub kind: Kind,
    pub text: String,
    pub heard: String,
    pub languages: Vec<String>,
    pub app: Option<String>,
    pub words: usize,
    pub seconds: f64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Totals {
    pub words: u64,
    pub dictations: u64,
    pub seconds: f64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct History {
    pub entries: Vec<Entry>,
    pub totals: Totals,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stats {
    pub words: u64,
    pub dictations: u64,
    pub minutes_saved: f64,
    pub words_per_minute: f64,
    /// Words dictated on each of the last 14 days, oldest first.
    pub last_14_days: Vec<u64>,
    pub languages: Vec<(String, u64)>,
}

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

pub fn count_words(text: &str) -> usize {
    text.split_whitespace().count()
}

impl History {
    pub fn add(&mut self, mut entry: Entry) -> Entry {
        entry.id = self.entries.first().map_or(1, |e| e.id + 1);
        // Voice notes are other people's words, so they don't count as words you dictated.
        if entry.kind != Kind::VoiceNote {
            self.totals.words += entry.words as u64;
            self.totals.dictations += 1;
            self.totals.seconds += entry.seconds;
        }
        self.entries.insert(0, entry.clone());
        self.entries.truncate(MAX_ENTRIES);
        entry
    }

    pub fn search(&self, query: &str) -> Vec<Entry> {
        let query = query.trim().to_lowercase();
        self.entries
            .iter()
            .filter(|e| {
                query.is_empty()
                    || e.text.to_lowercase().contains(&query)
                    || e.heard.to_lowercase().contains(&query)
                    || e.app.as_deref().is_some_and(|a| a.to_lowercase().contains(&query))
            })
            .take(300)
            .cloned()
            .collect()
    }

    pub fn delete(&mut self, id: u64) {
        self.entries.retain(|e| e.id != id);
    }

    /// Clears the list. The lifetime totals stay, so the stats keep counting.
    pub fn clear(&mut self) {
        self.entries.clear();
    }

    pub fn stats(&self, now: u64) -> Stats {
        let today = now / DAY_MS;
        let mut days = vec![0u64; 14];
        let mut languages: Vec<(String, u64)> = Vec::new();
        for entry in self.entries.iter().filter(|e| e.kind != Kind::VoiceNote) {
            let age = today.saturating_sub(entry.at / DAY_MS);
            if age < 14 {
                days[13 - age as usize] += entry.words as u64;
            }
            for code in &entry.languages {
                match languages.iter_mut().find(|(c, _)| c == code) {
                    Some((_, n)) => *n += 1,
                    None => languages.push((code.clone(), 1)),
                }
            }
        }
        languages.sort_by_key(|(_, count)| std::cmp::Reverse(*count));
        let minutes_spoken = self.totals.seconds / 60.0;
        let typing_minutes = self.totals.words as f64 / TYPING_WPM;
        Stats {
            words: self.totals.words,
            dictations: self.totals.dictations,
            minutes_saved: (typing_minutes - minutes_spoken).max(0.0),
            words_per_minute: if minutes_spoken > 0.05 { self.totals.words as f64 / minutes_spoken } else { 0.0 },
            last_14_days: days,
            languages,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(at: u64, text: &str, seconds: f64) -> Entry {
        Entry {
            id: 0,
            at,
            kind: Kind::Dictation,
            text: text.into(),
            heard: text.into(),
            languages: vec!["pcm".into(), "en".into()],
            app: Some("Slack".into()),
            words: count_words(text),
            seconds,
        }
    }

    #[test]
    fn counts_and_estimates_time_saved() {
        let mut history = History::default();
        let now = 30 * DAY_MS;
        history.add(entry(now, &"word ".repeat(80), 30.0));
        history.add(entry(now - DAY_MS, &"word ".repeat(40), 15.0));
        let stats = history.stats(now);
        assert_eq!(stats.words, 120);
        assert_eq!(stats.dictations, 2);
        assert!((stats.minutes_saved - 2.25).abs() < 1e-9);
        assert!((stats.words_per_minute - 160.0).abs() < 1e-9);
        assert_eq!(stats.last_14_days[13], 80);
        assert_eq!(stats.last_14_days[12], 40);
        assert_eq!(stats.languages[0], ("pcm".into(), 2));
    }

    #[test]
    fn keeps_totals_after_clearing() {
        let mut history = History::default();
        history.add(entry(0, "abeg come", 2.0));
        history.clear();
        assert!(history.search("").is_empty());
        assert_eq!(history.stats(0).words, 2);
    }

    #[test]
    fn leaves_voice_notes_out_of_your_stats() {
        let mut history = History::default();
        let mut note = entry(0, "someone else talking here", 20.0);
        note.kind = Kind::VoiceNote;
        history.add(note);
        assert_eq!(history.stats(0).words, 0);
        assert_eq!(history.search("").len(), 1);
    }

    #[test]
    fn searches_text_and_app() {
        let mut history = History::default();
        history.add(entry(0, "send the invoice", 2.0));
        assert_eq!(history.search("INVOICE").len(), 1);
        assert_eq!(history.search("slack").len(), 1);
        assert!(history.search("payroll").is_empty());
    }
}
