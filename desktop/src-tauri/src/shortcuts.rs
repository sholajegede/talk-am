use crate::flow;
use crate::state::{AppState, Mode};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Registers the dictation and command shortcuts from the settings, replacing any before.
pub fn register(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<AppState>();
    let result = try_register(app, &state);
    *state.shortcut_error.lock().unwrap() = result.clone().err();
    result
}

fn try_register(app: &AppHandle, state: &AppState) -> Result<(), String> {
    let settings = state.settings();
    let shortcuts = app.global_shortcut();
    let _ = shortcuts.unregister_all();
    let all = [
        (settings.dictate_shortcut, Mode::Dictate),
        (settings.command_shortcut, Mode::Command),
        (settings.read_shortcut, Mode::Read),
    ];
    for (keys, mode) in all {
        shortcuts
            .on_shortcut(keys.as_str(), move |app, _, event| match event.state() {
                ShortcutState::Pressed => flow::pressed(app, mode),
                ShortcutState::Released => flow::released(app, mode),
            })
            .map_err(|_| format!("{keys} is already used by another app. Pick another shortcut in Settings."))?;
    }
    Ok(())
}
