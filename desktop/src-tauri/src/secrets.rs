//! Keys live in the macOS Keychain or the Windows Credential Manager, never in a settings file
//! and never in the window's JavaScript. Each key is read once per launch and kept in memory.
//!
//! Development builds are unsigned and change on every rebuild, so macOS treats each one as a
//! new app and asks for your password on every Keychain read. In development the keys go in a
//! private file in the app's data folder instead.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

pub const PLOTWEAVER: &str = "plotweaver";

pub fn model_key_name(provider: &str) -> String {
    format!("model:{provider}")
}

fn cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    static CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();
    CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

static DEV_FILE: OnceLock<PathBuf> = OnceLock::new();

/// Tells development builds where to keep their keys. Release builds ignore it.
pub fn init(data_dir: PathBuf) {
    let _ = DEV_FILE.set(data_dir.join("dev-keys.json"));
}

pub fn get(name: &str) -> Option<String> {
    let mut cache = cache().lock().unwrap();
    if let Some(value) = cache.get(name) {
        return value.clone();
    }
    let value = store::read(name).filter(|v| !v.is_empty());
    cache.insert(name.to_owned(), value.clone());
    value
}

pub fn set(name: &str, value: &str) -> Result<(), String> {
    let value = value.trim();
    store::write(name, value)?;
    cache().lock().unwrap().insert(name.to_owned(), (!value.is_empty()).then(|| value.to_owned()));
    Ok(())
}

pub fn has(name: &str) -> bool {
    get(name).is_some()
}

#[cfg(not(debug_assertions))]
mod store {
    const SERVICE: &str = "com.sholajegede.talkam";

    pub fn read(name: &str) -> Option<String> {
        keyring::Entry::new(SERVICE, name).ok()?.get_password().ok()
    }

    pub fn write(name: &str, value: &str) -> Result<(), String> {
        let entry = keyring::Entry::new(SERVICE, name).map_err(|_| "Could not open the system keychain.")?;
        if value.is_empty() {
            let _ = entry.delete_credential();
            return Ok(());
        }
        entry.set_password(value).map_err(|e| format!("Could not save the key: {e}"))
    }
}

#[cfg(debug_assertions)]
mod store {
    // Release builds use the keychain; development builds keep the crate linked so both build the same way.
    use keyring as _;

    use super::DEV_FILE;
    use std::collections::HashMap;

    fn load() -> HashMap<String, String> {
        DEV_FILE
            .get()
            .and_then(|path| std::fs::read(path).ok())
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }

    pub fn read(name: &str) -> Option<String> {
        load().remove(name)
    }

    pub fn write(name: &str, value: &str) -> Result<(), String> {
        let path = DEV_FILE.get().ok_or("Keys are not ready yet.")?;
        let mut keys = load();
        if value.is_empty() {
            keys.remove(name);
        } else {
            keys.insert(name.to_owned(), value.to_owned());
        }
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        std::fs::write(path, serde_json::to_vec(&keys).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
        }
        Ok(())
    }
}
