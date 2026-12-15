//! What happens between pressing the shortcut and the text appearing.

use crate::history::{count_words, now_ms, Entry, Kind};
use crate::secrets;
use crate::state::{AppState, Mode, Session};
use crate::system;
use serde::Serialize;
use std::time::{Duration, Instant};
use talkam_core::{command, dictate, encode_wav, style_for_app, DictationInput, Model, Plotweaver, Style, SAMPLE_RATE};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};

/// A tap shorter than this starts hands-free mode instead of hold-to-talk.
const TAP: Duration = Duration::from_millis(350);
const MIN_SECONDS: f32 = 0.4;
const LEVEL_EVERY: Duration = Duration::from_millis(50);
const OVERLAY_BOTTOM_GAP: f64 = 96.0;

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

pub fn pressed(app: &AppHandle, mode: Mode) {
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
            let id = {
                let mut next = state.next_session.lock().unwrap();
                *next += 1;
                *next
            };
            *session = Session::Recording { mode, started: Instant::now(), hands_free: false, app: app_name, id };
            drop(session);
            emit(app, "listening", mode, false, None);
            show_overlay(app);
            pump_levels(app.clone(), id);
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

/// Sends the microphone level to the overlay while this recording lasts, and stops the
/// recording at the time limit.
fn pump_levels(app: AppHandle, id: u64) {
    tauri::async_runtime::spawn(async move {
        let started = Instant::now();
        loop {
            tokio::time::sleep(LEVEL_EVERY).await;
            let state = app.state::<AppState>();
            let current = matches!(&*state.session.lock().unwrap(), Session::Recording { id: active, .. } if *active == id);
            if !current {
                break;
            }
            let _ = app.emit_to("overlay", "level", state.recorder.level());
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
    let seconds = samples.len() as f32 / SAMPLE_RATE as f32;
    if seconds < MIN_SECONDS {
        *state.session.lock().unwrap() = Session::Idle;
        emit(app, "idle", mode, false, None);
        hide_overlay(app);
        return;
    }
    emit(app, "writing", mode, false, None);

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let result = write(&app, mode, encode_wav(&samples), app_name, started.elapsed().as_secs_f64()).await;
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

async fn write(app: &AppHandle, mode: Mode, wav: Vec<u8>, app_name: Option<String>, seconds: f64) -> Result<(), String> {
    let state = app.state::<AppState>();
    let settings = state.settings();
    let plotweaver = Plotweaver::new(secrets::get(secrets::PLOTWEAVER).unwrap_or_default()).map_err(|e| e.to_string())?;
    let model_key = secrets::get(&secrets::model_key_name(&settings.provider)).unwrap_or_default();
    let model = Model::from_settings(&settings.provider, &model_key, &settings.model, &settings.base_url);

    let (kind, text, heard, languages) = match mode {
        Mode::Dictate => {
            let style = if settings.styles_by_app { style_for_app(app_name.as_deref(), &settings.app_styles) } else { Style::Plain };
            let input = DictationInput {
                wav,
                write_in: settings.write_in,
                words: settings.words.clone(),
                snippets: settings.snippets.clone(),
                style,
            };
            let result = dictate(input, &plotweaver, &model).await.map_err(|e| e.to_string())?;
            let kind = if result.snippet.is_some() { Kind::Snippet } else { Kind::Dictation };
            (kind, result.text, result.heard, result.languages)
        }
        Mode::Command => {
            let handle = app.clone();
            let selection = tauri::async_runtime::spawn_blocking(move || system::selected_text(&handle))
                .await
                .map_err(|_| "Could not read the selected text.".to_string())??;
            let result = command(wav, selection, &settings.words, &plotweaver, &model).await.map_err(|e| e.to_string())?;
            (Kind::Command, result.text, result.instruction, result.languages)
        }
    };

    let pasted = text.clone();
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || system::paste(&handle, &pasted))
        .await
        .map_err(|_| "Could not type the text.".to_string())??;

    let entry = Entry {
        id: 0,
        at: now_ms(),
        kind,
        words: count_words(&text),
        text,
        heard,
        languages,
        app: app_name,
        seconds,
    };
    let saved = state.history.lock().unwrap().add(entry);
    state.save_history();
    let _ = app.emit("history", saved);
    Ok(())
}
