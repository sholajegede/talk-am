//! Talking to the rest of the computer: which app is in front, the selected text, and
//! typing the result where the cursor is.

use arboard::Clipboard;
use enigo::{Direction, Enigo, Key, Keyboard, Settings};
use std::sync::mpsc;
use std::thread::sleep;
use std::time::Duration;
use tauri::AppHandle;

const PASTE_SETTLE: Duration = Duration::from_millis(350);
const COPY_SETTLE: Duration = Duration::from_millis(180);
const NOTHING_SELECTED: &str = "\u{2063}talk-am-nothing-selected\u{2063}";

#[cfg(target_os = "macos")]
const MODIFIER: Key = Key::Meta;
#[cfg(not(target_os = "macos"))]
const MODIFIER: Key = Key::Control;

pub fn front_app() -> Option<String> {
    active_win_pos_rs::get_active_window()
        .ok()
        .map(|w| w.app_name)
        .filter(|name| !name.is_empty() && name != "Talk Am" && name != "talk-am")
}

/// Presses Cmd or Ctrl with a letter. macOS only lets the main thread look up which key types
/// a letter, so the key presses run there and this thread waits for them.
fn shortcut(app: &AppHandle, letter: char) -> Result<(), String> {
    let (done, wait) = mpsc::channel();
    app.run_on_main_thread(move || {
        let _ = done.send(press(letter));
    })
    .map_err(|_| "Could not type the text.".to_string())?;
    wait.recv_timeout(Duration::from_secs(3)).map_err(|_| "Could not type the text.".to_string())?
}

const NO_TYPING: &str = "Talk Am needs permission to type. Allow it in your system settings.";

fn press(letter: char) -> Result<(), String> {
    let mut enigo = Enigo::new(&Settings::default()).map_err(|_| NO_TYPING.to_string())?;
    let fail = |_| NO_TYPING.to_string();
    // The shortcut's own keys may still be down; lift them so the app sees a clean Cmd+letter.
    for key in [Key::Alt, Key::Shift, Key::Control, Key::Meta] {
        let _ = enigo.key(key, Direction::Release);
    }
    enigo.key(MODIFIER, Direction::Press).map_err(fail)?;
    enigo.key(Key::Unicode(letter), Direction::Click).map_err(fail)?;
    enigo.key(MODIFIER, Direction::Release).map_err(fail)?;
    Ok(())
}

/// Copies the selection with the normal copy shortcut and reads it, then puts the clipboard
/// back the way it was.
pub fn selected_text(app: &AppHandle) -> Result<Option<String>, String> {
    let mut clipboard = Clipboard::new().map_err(|_| "Could not open the clipboard.")?;
    let before = clipboard.get_text().ok();
    clipboard.set_text(NOTHING_SELECTED).map_err(|_| "Could not use the clipboard.")?;
    shortcut(app, 'c')?;
    sleep(COPY_SETTLE);
    let copied = clipboard.get_text().ok().filter(|t| t != NOTHING_SELECTED && !t.trim().is_empty());
    match before {
        Some(text) => {
            let _ = clipboard.set_text(text);
        }
        None => {
            let _ = clipboard.clear();
        }
    }
    Ok(copied)
}

/// Pastes the text where the cursor is and restores whatever text was on the clipboard.
pub fn paste(app: &AppHandle, text: &str) -> Result<(), String> {
    let mut clipboard = Clipboard::new().map_err(|_| "Could not open the clipboard.")?;
    let before = clipboard.get_text().ok();
    clipboard.set_text(text).map_err(|_| "Could not use the clipboard.")?;
    shortcut(app, 'v')?;
    sleep(PASTE_SETTLE);
    if let Some(previous) = before {
        let _ = clipboard.set_text(previous);
    }
    Ok(())
}

pub fn copy(text: &str) -> Result<(), String> {
    Clipboard::new()
        .and_then(|mut c| c.set_text(text))
        .map_err(|_| "Could not use the clipboard.".to_string())
}

#[cfg(target_os = "macos")]
pub fn can_type() -> bool {
    macos_accessibility_client::accessibility::application_is_trusted()
}

#[cfg(not(target_os = "macos"))]
pub fn can_type() -> bool {
    true
}

#[cfg(target_os = "macos")]
pub fn ask_to_type() {
    macos_accessibility_client::accessibility::application_is_trusted_with_prompt();
}

#[cfg(not(target_os = "macos"))]
pub fn ask_to_type() {}

/// Whether pressing the Fn (globe) key also does something in macOS, such as opening the emoji
/// picker. Holding Fn to talk works best with it set to Do Nothing.
#[cfg(target_os = "macos")]
pub fn globe_key_busy() -> bool {
    std::process::Command::new("defaults")
        .args(["read", "com.apple.HIToolbox", "AppleFnUsageType"])
        .output()
        .ok()
        .map(|out| String::from_utf8_lossy(&out.stdout).trim() != "0")
        .unwrap_or(true)
}

#[cfg(not(target_os = "macos"))]
pub fn globe_key_busy() -> bool {
    false
}
