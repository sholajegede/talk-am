//! What happens between pressing a shortcut and the text appearing, or the voice reading.

use crate::history::{count_words, now_ms, Entry, Kind};
use crate::secrets;
use crate::state::{AppState, Live, Mode, Session};
use crate::system;
use serde::Serialize;
use std::time::{Duration, Instant};
use talkam_core::{
    command, dictate, encode_wav, read_aloud, style_for_app, transcribe_live, DictationInput, Model, Plotweaver, Style,
    Transcript, SAMPLE_RATE,
};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};

/// A tap shorter than this starts hands-free mode instead of hold-to-talk.
const TAP: Duration = Duration::from_millis(350);
const MIN_SECONDS: f32 = 0.4;
const PUMP_EVERY: Duration = Duration::from_millis(50);
const OVERLAY_BOTTOM_GAP: f64 = 72.0;
/// How long to wait for the live transcript after letting go before transcribing the recording instead.
const LIVE_WAIT: Duration = Duration::from_secs(10);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub state: &'static str,
    pub mode: Mode,
    pub hands_free: bool,
    pub message: Option<String>,
}

fn emit(app: &AppHandle, state: &'static str, mode: Mode, hands_free: bool, message: Option<String>) {
    let _ = app.emit("status", Status { state, mode, hands_free, message });
}

fn show_overlay(app: &AppHandle) {
    let Some(overlay) = app.get_webview_window("overlay") else { return };
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    if let (Some(monitor), Ok(size)) = (monitor, overlay.outer_size()) {
        let area = monitor.work_area();
        let x = area.position.x + (area.size.width as i32 - size.width as i32) / 2;
        let y = area.position.y + area.size.height as i32
            - size.height as i32
            - (OVERLAY_BOTTOM_GAP * monitor.scale_factor()) as i32;
        let _ = overlay.set_position(PhysicalPosition::new(x, y));
    }
    let _ = overlay.show();
}

fn hide_overlay(app: &AppHandle) {
    if let Some(overlay) = app.get_webview_window("overlay") {
        let _ = overlay.hide();
    }
}

fn fail(app: &AppHandle, mode: Mode, message: String) {
    emit(app, "error", mode, false, Some(message));
    show_overlay(app);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(3800)).await;
        let state = app.state::<AppState>();
        if matches!(*state.session.lock().unwrap(), Session::Idle) {
            hide_overlay(&app);
        }
    });
}

fn plotweaver() -> Result<Plotweaver, String> {
    Plotweaver::new(secrets::get(secrets::PLOTWEAVER).unwrap_or_default()).map_err(|e| e.to_string())
}

pub fn pressed(app: &AppHandle, mode: Mode) {
    if mode == Mode::Read {
        return read_pressed(app);
    }
    let state = app.state::<AppState>();
    let mut session = state.session.lock().unwrap();
    match &*session {
        Session::Idle => {
            if !system::can_type() {
                drop(session);
                system::ask_to_type();
                fail(app, mode, "Allow Talk Am under Accessibility in System Settings, then try again.".into());
                return;
            }
            let app_name = system::front_app();
            if let Err(message) = state.recorder.start() {
                drop(session);
                fail(app, mode, message);
                return;
            }
            let id = state.next_id();
            *session = Session::Recording { mode, started: Instant::now(), hands_free: false, app: app_name, id };
            drop(session);
            start_live(app);
            emit(app, "listening", mode, false, None);
            show_overlay(app);
            pump(app.clone(), id);
        }
        Session::Recording { hands_free: true, mode: current, .. } if *current == mode => {
            drop(session);
            finish(app);
        }
        _ => {}
    }
}

pub fn released(app: &AppHandle, mode: Mode) {
    let state = app.state::<AppState>();
    let mut session = state.session.lock().unwrap();
    if let Session::Recording { mode: current, started, hands_free, .. } = &mut *session {
        if *current != mode || *hands_free {
            return;
        }
        if started.elapsed() < TAP {
            *hands_free = true;
            drop(session);
            emit(app, "listening", mode, true, None);
        } else {
            drop(session);
            finish(app);
        }
    }
}

/// Drops the recording without writing anything, as when a held key turns out to be part of a key combination.
pub fn cancel(app: &AppHandle) {
    let state = app.state::<AppState>();
    let mode = {
        let mut session = state.session.lock().unwrap();
        let Session::Recording { mode, hands_free: false, .. } = &*session else { return };
        let mode = *mode;
        *session = Session::Idle;
        mode
    };
    let _ = state.recorder.stop();
    if let Some(live) = state.live.lock().unwrap().take() {
        live.task.abort();
    }
    emit(app, "idle", mode, false, None);
    hide_overlay(app);
}

/// Opens a live transcription when it is turned on, so words show up while the person talks.
fn start_live(app: &AppHandle) {
    let state = app.state::<AppState>();
    let settings = state.settings();
    let Ok(plotweaver) = plotweaver() else { return };
    if !settings.live_words {
        return;
    }
    let (audio, receiver) = tokio::sync::mpsc::channel::<Vec<u8>>(256);
    let overlay = app.clone();
    let task = tauri::async_runtime::spawn(async move {
        transcribe_live(&plotweaver, &settings.words, receiver, move |text| {
            let _ = overlay.emit_to("overlay", "live", text.display());
        })
        .await
    });
    *state.live.lock().unwrap() = Some(Live { audio, task });
}

/// While this recording lasts: sends the level to the overlay, feeds new audio to the live
/// transcription, and stops the recording at the time limit.
fn pump(app: AppHandle, id: u64) {
    tauri::async_runtime::spawn(async move {
        let started = Instant::now();
        let mut sent = 0usize;
        loop {
            tokio::time::sleep(PUMP_EVERY).await;
            let state = app.state::<AppState>();
            let current = matches!(&*state.session.lock().unwrap(), Session::Recording { id: active, .. } if *active == id);
            if !current {
                break;
            }
            let _ = app.emit_to("overlay", "level", state.recorder.level());
            let audio = state.live.lock().unwrap().as_ref().map(|live| live.audio.clone());
            if let Some(audio) = audio {
                let pcm = state.recorder.drain_pcm(&mut sent);
                if !pcm.is_empty() && audio.send(pcm).await.is_err() {
                    state.live.lock().unwrap().take();
                }
            }
            if started.elapsed() >= Duration::from_secs(crate::audio::MAX_SECONDS) {
                finish(&app);
                break;
            }
        }
    });
}

pub fn finish(app: &AppHandle) {
    let state = app.state::<AppState>();
    let (mode, started, app_name) = {
        let mut session = state.session.lock().unwrap();
        match std::mem::replace(&mut *session, Session::Working) {
            Session::Recording { mode, started, app, .. } => (mode, started, app),
            other => {
                *session = other;
                return;
            }
        }
    };
    let samples = state.recorder.stop();
    let live = state.live.lock().unwrap().take();
    let seconds = samples.len() as f32 / SAMPLE_RATE as f32;
    if seconds < MIN_SECONDS {
        if let Some(live) = live {
            live.task.abort();
        }
        *state.session.lock().unwrap() = Session::Idle;
        emit(app, "idle", mode, false, None);
        hide_overlay(app);
        return;
    }
    emit(app, "writing", mode, false, None);

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let heard = match live {
            Some(Live { audio, task }) => {
                drop(audio);
                match tokio::time::timeout(LIVE_WAIT, task).await {
                    Ok(Ok(Ok(transcript))) if !transcript.text.is_empty() => Some(transcript),
                    _ => None,
                }
            }
            None => None,
        };
        let result = write(&app, mode, encode_wav(&samples), heard, app_name, started.elapsed().as_secs_f64()).await;
        let state = app.state::<AppState>();
        *state.session.lock().unwrap() = Session::Idle;
        match result {
            Ok(()) => {
                emit(&app, "idle", mode, false, None);
                hide_overlay(&app);
            }
            Err(message) => fail(&app, mode, message),
        }
    });
}

fn model(settings: &crate::settings::Settings) -> Model {
    let key = secrets::get(&secrets::model_key_name(&settings.provider)).unwrap_or_default();
    Model::from_settings(&settings.provider, &key, &settings.model, &settings.base_url)
}

async fn write(
    app: &AppHandle,
    mode: Mode,
    wav: Vec<u8>,
    heard: Option<Transcript>,
    app_name: Option<String>,
    seconds: f64,
) -> Result<(), String> {
    let state = app.state::<AppState>();
    let settings = state.settings();
    let plotweaver = plotweaver()?;
    let model = model(&settings);

    let (kind, text, said, languages) = match mode {
        Mode::Command => {
            let handle = app.clone();
            let selection = tauri::async_runtime::spawn_blocking(move || system::selected_text(&handle))
                .await
                .map_err(|_| "Could not read the selected text.".to_string())??;
            let result = command(wav, heard, selection, &settings.words, &plotweaver, &model)
                .await
                .map_err(|e| e.to_string())?;
            (Kind::Command, result.text, result.instruction, result.languages)
        }
        _ => {
            let style = if settings.styles_by_app { style_for_app(app_name.as_deref(), &settings.app_styles) } else { Style::Plain };
            let input = DictationInput {
                wav,
                heard,
                write_in: settings.write_in,
                words: settings.words.clone(),
                snippets: settings.snippets.clone(),
                style,
            };
            let result = dictate(input, &plotweaver, &model).await.map_err(|e| e.to_string())?;
            let kind = if result.snippet.is_some() { Kind::Snippet } else { Kind::Dictation };
            (kind, result.text, result.heard, result.languages)
        }
    };

    let pasted = text.clone();
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || system::paste(&handle, &pasted))
        .await
        .map_err(|_| "Could not type the text.".to_string())??;

    save(app, Entry { id: 0, at: now_ms(), kind, words: count_words(&text), text, heard: said, languages, app: app_name, seconds });
    Ok(())
}

pub fn save(app: &AppHandle, entry: Entry) -> Entry {
    let state = app.state::<AppState>();
    let saved = state.history.lock().unwrap().add(entry);
    state.save_history();
    let _ = app.emit("history", &saved);
    saved
}

/// Reads the selected text aloud in the chosen language. Pressing again stops it.
fn read_pressed(app: &AppHandle) {
    let state = app.state::<AppState>();
    let id = {
        let mut session = state.session.lock().unwrap();
        match &*session {
            Session::Reading { .. } => {
                *session = Session::Idle;
                drop(session);
                state.player.stop();
                emit(app, "idle", Mode::Read, false, None);
                hide_overlay(app);
                return;
            }
            Session::Idle => {
                let id = state.next_id();
                *session = Session::Reading { id };
                id
            }
            _ => return,
        }
    };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let handle = app.clone();
        let selection = tauri::async_runtime::spawn_blocking(move || system::selected_text(&handle)).await;
        let text = match selection {
            Ok(Ok(Some(text))) => text,
            Ok(Err(message)) => return end_reading(&app, id, Some(message)),
            _ => return end_reading(&app, id, Some("Select some text first, then press the shortcut.".into())),
        };
        let language = app.state::<AppState>().settings().read_in;
        emit(&app, "reading", Mode::Read, false, Some(language.label().into()));
        show_overlay(&app);
        if let Err(message) = speak(&app, id, &text, language).await {
            return end_reading(&app, id, Some(message));
        }
        end_reading(&app, id, None);
    });
}

/// Voices text clip by clip, starting playback on the first, then waits for it to finish.
/// Stops early when the reading `id` is no longer the current session.
pub async fn speak(app: &AppHandle, id: u64, text: &str, language: talkam_core::Language) -> Result<(), String> {
    let state = app.state::<AppState>();
    let still_reading = || matches!(*state.session.lock().unwrap(), Session::Reading { id: active } if active == id);
    let plotweaver = plotweaver()?;
    read_aloud(text, language, &plotweaver, |clip| {
        if still_reading() {
            state.player.play(clip);
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    tokio::time::sleep(Duration::from_millis(250)).await;
    while still_reading() && state.player.busy() {
        tokio::time::sleep(Duration::from_millis(150)).await;
    }
    Ok(())
}

fn end_reading(app: &AppHandle, id: u64, error: Option<String>) {
    let state = app.state::<AppState>();
    {
        let mut session = state.session.lock().unwrap();
        if !matches!(*session, Session::Reading { id: active } if active == id) {
            return;
        }
        *session = Session::Idle;
    }
    match error {
        Some(message) => fail(app, Mode::Read, message),
        None => {
            emit(app, "idle", Mode::Read, false, None);
            hide_overlay(app);
        }
    }
}

/// Starts reading text from the app's own window, such as a voice note's transcript.
pub fn read_text(app: &AppHandle, text: String) -> Result<(), String> {
    let state = app.state::<AppState>();
    let id = {
        let mut session = state.session.lock().unwrap();
        if let Session::Reading { .. } = *session {
            state.player.stop();
        } else if !matches!(*session, Session::Idle) {
            return Err("Talk Am is busy. Try again in a moment.".into());
        }
        let id = state.next_id();
        *session = Session::Reading { id };
        id
    };
    let language = state.settings().read_in;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let _ = app.emit("reading", true);
        let result = speak(&app, id, &text, language).await;
        let _ = app.emit("reading", false);
        let state = app.state::<AppState>();
        let mut session = state.session.lock().unwrap();
        if matches!(*session, Session::Reading { id: active } if active == id) {
            *session = Session::Idle;
        }
        drop(session);
        if let Err(message) = result {
            let _ = app.emit("read-error", message);
        }
    });
    Ok(())
}

pub fn stop_reading(app: &AppHandle) {
    let state = app.state::<AppState>();
    let mut session = state.session.lock().unwrap();
    if let Session::Reading { .. } = *session {
        *session = Session::Idle;
        state.player.stop();
    }
}
