use crate::documents::{DocKind, Document, WriteTarget};
use crate::history::{count_words, now_ms, Entry, Kind, Stats};
use crate::secrets;
use crate::settings::Settings;
use crate::state::AppState;
use crate::{flow, holdkey, shortcuts, system, tray};
use serde::Serialize;
use talkam_core::{dictate, list_models, DictationInput, Model, Plotweaver, Provider, Style, WriteIn, PROVIDERS};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    settings: Settings,
    has_plotweaver_key: bool,
    has_model_key: bool,
    providers: &'static [Provider],
    platform: &'static str,
    can_type: bool,
    globe_key_busy: bool,
    shortcut_error: Option<String>,
    version: String,
}

fn view(app: &AppHandle, state: &AppState) -> View {
    let settings = state.settings();
    let globe_key_busy = settings.hold_key == holdkey::HoldKey::Fn && system::globe_key_busy();
    View {
        has_plotweaver_key: secrets::has(secrets::PLOTWEAVER),
        has_model_key: secrets::has(&secrets::model_key_name(&settings.provider)),
        settings,
        providers: PROVIDERS,
        platform: if cfg!(target_os = "macos") { "macos" } else if cfg!(target_os = "windows") { "windows" } else { "linux" },
        can_type: system::can_type(),
        globe_key_busy,
        shortcut_error: state.shortcut_error.lock().unwrap().clone(),
        version: app.package_info().version.to_string(),
    }
}

#[tauri::command]
pub fn get_view(app: AppHandle, state: State<AppState>) -> View {
    view(&app, &state)
}

#[tauri::command]
pub fn save_settings(app: AppHandle, state: State<AppState>, settings: Settings) -> Result<View, String> {
    let previous = state.settings();
    state.save_settings(settings.clone())?;
    if previous.dictate_shortcut != settings.dictate_shortcut
        || previous.command_shortcut != settings.command_shortcut
        || previous.read_shortcut != settings.read_shortcut
    {
        if let Err(message) = shortcuts::register(&app) {
            state.save_settings(previous)?;
            let _ = shortcuts::register(&app);
            return Err(message);
        }
    }
    if previous.hold_key != settings.hold_key {
        holdkey::set(settings.hold_key);
    }
    tray::refresh(&app);
    let _ = app.emit("settings", &settings);
    Ok(view(&app, &state))
}

/// Saves a key to the system keychain. Keys go in, but never come back out to the window.
#[tauri::command]
pub fn set_key(app: AppHandle, state: State<AppState>, which: String, value: String) -> Result<View, String> {
    let name = match which.as_str() {
        "plotweaver" => secrets::PLOTWEAVER.to_owned(),
        "model" => secrets::model_key_name(&state.settings().provider),
        _ => return Err("Unknown key.".into()),
    };
    secrets::set(&name, &value)?;
    Ok(view(&app, &state))
}

#[tauri::command]
pub async fn models(state: State<'_, AppState>) -> Result<Vec<String>, String> {
    let settings = state.settings();
    let key = secrets::get(&secrets::model_key_name(&settings.provider)).unwrap_or_default();
    list_models(&settings.provider, &key, &settings.base_url).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub fn history(state: State<AppState>, query: String) -> Vec<Entry> {
    state.history.lock().unwrap().search(&query)
}

#[tauri::command]
pub fn stats(state: State<AppState>) -> Stats {
    state.history.lock().unwrap().stats(now_ms())
}

#[tauri::command]
pub fn delete_entry(state: State<AppState>, id: u64) {
    state.history.lock().unwrap().delete(id);
    state.save_history();
}

#[tauri::command]
pub fn clear_history(state: State<AppState>) {
    state.history.lock().unwrap().clear();
    state.save_history();
}

#[tauri::command]
pub fn copy_text(text: String) -> Result<(), String> {
    system::copy(&text)
}

#[tauri::command]
pub fn ask_permission(app: AppHandle, which: String) {
    use tauri_plugin_opener::OpenerExt;
    if which == "typing" {
        system::ask_to_type();
    }
    let url = match (which.as_str(), cfg!(target_os = "macos")) {
        ("typing", true) => "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
        ("microphone", true) => "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
        ("keyboard", true) => "x-apple.systempreferences:com.apple.Keyboard-Settings.extension",
        ("microphone", false) => "ms-settings:privacy-microphone",
        _ => return,
    };
    let _ = app.opener().open_url(url, None::<&str>);
}

#[tauri::command]
pub fn hide_window(app: AppHandle) {
    crate::window::hide_main(&app);
}

#[tauri::command]
pub fn overlay_ready(app: AppHandle) -> bool {
    app.get_webview_window("overlay").is_some()
}

/// Plotweaver takes files up to 25 MB.
const MAX_NOTE_BYTES: u64 = 25 * 1024 * 1024;

/// Turns a voice note, such as one saved from WhatsApp, into text in the chosen language.
#[tauri::command]
pub async fn transcribe_note(app: AppHandle, path: String) -> Result<Entry, String> {
    let file = std::path::PathBuf::from(&path);
    let name = file.file_name().and_then(|n| n.to_str()).unwrap_or("note.ogg").to_owned();
    let size = std::fs::metadata(&file).map_err(|_| "Could not open that file.".to_string())?.len();
    if size > MAX_NOTE_BYTES {
        return Err("That file is over 25 MB. Try a shorter voice note.".into());
    }
    let audio = tauri::async_runtime::spawn_blocking(move || std::fs::read(file))
        .await
        .map_err(|_| "Could not open that file.".to_string())?
        .map_err(|_| "Could not open that file.".to_string())?;

    let settings = app.state::<AppState>().settings();
    let plotweaver = Plotweaver::new(secrets::get(secrets::PLOTWEAVER).unwrap_or_default()).map_err(|e| e.to_string())?;
    let key = secrets::get(&secrets::model_key_name(&settings.provider)).unwrap_or_default();
    let model = Model::from_settings(&settings.provider, &key, &settings.model, &settings.base_url);

    let heard = plotweaver.transcribe_file(audio, &name, &settings.words).await.map_err(|e| e.to_string())?;
    if heard.text.is_empty() {
        return Err("No speech found in that file.".into());
    }
    let input = DictationInput {
        wav: Vec::new(),
        heard: Some(heard),
        write_in: settings.write_in,
        words: settings.words.clone(),
        snippets: Vec::new(),
        style: Style::Plain,
    };
    let result = dictate(input, &plotweaver, &model).await.map_err(|e| e.to_string())?;
    Ok(crate::flow::save(
        &app,
        Entry {
            id: 0,
            at: now_ms(),
            kind: Kind::VoiceNote,
            words: count_words(&result.text),
            text: result.text,
            heard: result.heard,
            languages: result.languages,
            app: Some(name),
            seconds: 0.0,
        },
    ))
}

#[tauri::command]
pub fn read_text(app: AppHandle, text: String) -> Result<(), String> {
    crate::flow::read_text(&app, text)
}

#[tauri::command]
pub fn stop_reading(app: AppHandle) {
    crate::flow::stop_reading(&app);
}

#[tauri::command]
pub fn documents(state: State<AppState>) -> Vec<Document> {
    state.documents.lock().unwrap().list()
}

#[tauri::command]
pub fn create_document(state: State<AppState>, kind: DocKind, write_in: WriteIn) -> Result<Document, String> {
    let document = state.documents.lock().unwrap().create(kind, write_in);
    state.save_documents()?;
    Ok(document)
}

#[tauri::command]
pub fn save_document(state: State<AppState>, document: Document) -> Result<Document, String> {
    let saved = state.documents.lock().unwrap().update(document).ok_or("This document was deleted.")?;
    state.save_documents()?;
    Ok(saved)
}

#[tauri::command]
pub fn delete_document(state: State<AppState>, id: u64) -> Result<(), String> {
    state.documents.lock().unwrap().delete(id);
    state.save_documents()
}

/// Tells the app which document is open, so speech while the window is in front goes into it.
#[tauri::command]
pub fn set_write_target(state: State<AppState>, target: Option<WriteTarget>) {
    *state.write_target.lock().unwrap() = target;
}

#[tauri::command]
pub fn write_talk(app: AppHandle) -> Result<(), String> {
    flow::write_talk(&app)
}

/// Saves a document as a text or Markdown file where the person chose.
#[tauri::command]
pub fn export_document(path: String, text: String) -> Result<(), String> {
    std::fs::write(&path, text).map_err(|e| format!("Could not save the file: {e}"))
}
