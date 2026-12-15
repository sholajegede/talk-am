use crate::history::{now_ms, Entry, Stats};
use crate::secrets;
use crate::settings::Settings;
use crate::state::AppState;
use crate::{shortcuts, system, tray};
use serde::Serialize;
use talkam_core::{list_models, Provider, PROVIDERS};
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
    shortcut_error: Option<String>,
    version: String,
}

fn view(app: &AppHandle, state: &AppState) -> View {
    let settings = state.settings();
    View {
        has_plotweaver_key: secrets::has(secrets::PLOTWEAVER),
        has_model_key: secrets::has(&secrets::model_key_name(&settings.provider)),
        settings,
        providers: PROVIDERS,
        platform: if cfg!(target_os = "macos") { "macos" } else if cfg!(target_os = "windows") { "windows" } else { "linux" },
        can_type: system::can_type(),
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
    if previous.dictate_shortcut != settings.dictate_shortcut || previous.command_shortcut != settings.command_shortcut {
        if let Err(message) = shortcuts::register(&app) {
            state.save_settings(previous)?;
            let _ = shortcuts::register(&app);
            return Err(message);
        }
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
