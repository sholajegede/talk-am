use crate::audio::Recorder;
use crate::documents::{Documents, WriteTarget};
use crate::history::History;
use crate::player::Player;
use crate::settings::{self, Settings};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Instant;
use talkam_core::Transcript;
use tokio::sync::mpsc;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Dictate,
    Command,
    Read,
}

pub enum Session {
    Idle,
    Recording {
        mode: Mode,
        started: Instant,
        hands_free: bool,
        app: Option<String>,
        id: u64,
        /// Set when the words go into a document in the Write space instead of the app in front.
        target: Option<WriteTarget>,
    },
    Working,
    Reading { id: u64 },
}

/// A live transcription running while the person talks. Dropping `audio` ends it.
pub struct Live {
    pub audio: mpsc::Sender<Vec<u8>>,
    pub task: tauri::async_runtime::JoinHandle<talkam_core::Result<Transcript>>,
}

pub struct AppState {
    pub settings: Mutex<Settings>,
    pub history: Mutex<History>,
    pub documents: Mutex<Documents>,
    /// The kind and language of the document open in the Write space, if any.
    pub write_target: Mutex<Option<WriteTarget>>,
    pub session: Mutex<Session>,
    pub recorder: Recorder,
    pub player: Player,
    pub live: Mutex<Option<Live>>,
    pub next_session: Mutex<u64>,
    /// Set when the shortcut could not be registered, usually because another app owns it.
    pub shortcut_error: Mutex<Option<String>>,
    settings_path: PathBuf,
    history_path: PathBuf,
    documents_path: PathBuf,
}

impl AppState {
    pub fn load(dir: PathBuf) -> Self {
        let settings_path = dir.join("settings.json");
        let history_path = dir.join("history.json");
        let documents_path = dir.join("documents.json");
        Self {
            settings: Mutex::new(settings::load(&settings_path)),
            history: Mutex::new(settings::load(&history_path)),
            documents: Mutex::new(settings::load(&documents_path)),
            write_target: Mutex::new(None),
            session: Mutex::new(Session::Idle),
            recorder: Recorder::new(),
            player: Player::new(),
            live: Mutex::new(None),
            next_session: Mutex::new(0),
            shortcut_error: Mutex::new(None),
            settings_path,
            history_path,
            documents_path,
        }
    }

    pub fn next_id(&self) -> u64 {
        let mut next = self.next_session.lock().unwrap();
        *next += 1;
        *next
    }

    pub fn settings(&self) -> Settings {
        self.settings.lock().unwrap().clone()
    }

    pub fn save_settings(&self, value: Settings) -> Result<(), String> {
        settings::save(&self.settings_path, &value).map_err(|e| format!("Could not save settings: {e}"))?;
        *self.settings.lock().unwrap() = value;
        Ok(())
    }

    pub fn save_documents(&self) -> Result<(), String> {
        let documents = self.documents.lock().unwrap();
        settings::save(&self.documents_path, &*documents).map_err(|e| format!("Could not save your writing: {e}"))
    }

    pub fn save_history(&self) {
        let history = self.history.lock().unwrap();
        if let Err(error) = settings::save(&self.history_path, &*history) {
            eprintln!("could not save history: {error}");
        }
    }
}
