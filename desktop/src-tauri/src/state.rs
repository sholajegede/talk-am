use crate::audio::Recorder;
use crate::history::History;
use crate::settings::{self, Settings};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Dictate,
    Command,
}

pub enum Session {
    Idle,
    Recording { mode: Mode, started: Instant, hands_free: bool, app: Option<String>, id: u64 },
    Working,
}

pub struct AppState {
    pub settings: Mutex<Settings>,
    pub history: Mutex<History>,
    pub session: Mutex<Session>,
    pub recorder: Recorder,
    pub next_session: Mutex<u64>,
    /// Set when the shortcut could not be registered, usually because another app owns it.
    pub shortcut_error: Mutex<Option<String>>,
    settings_path: PathBuf,
    history_path: PathBuf,
}

impl AppState {
    pub fn load(dir: PathBuf) -> Self {
        let settings_path = dir.join("settings.json");
        let history_path = dir.join("history.json");
        Self {
            settings: Mutex::new(settings::load(&settings_path)),
            history: Mutex::new(settings::load(&history_path)),
            session: Mutex::new(Session::Idle),
            recorder: Recorder::new(),
            next_session: Mutex::new(0),
            shortcut_error: Mutex::new(None),
            settings_path,
            history_path,
        }
    }

    pub fn settings(&self) -> Settings {
        self.settings.lock().unwrap().clone()
    }

    pub fn save_settings(&self, value: Settings) -> Result<(), String> {
        settings::save(&self.settings_path, &value).map_err(|e| format!("Could not save settings: {e}"))?;
        *self.settings.lock().unwrap() = value;
        Ok(())
    }

    pub fn save_history(&self) {
        let history = self.history.lock().unwrap();
        if let Err(error) = settings::save(&self.history_path, &*history) {
            eprintln!("could not save history: {error}");
        }
    }
}
