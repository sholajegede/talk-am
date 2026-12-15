use crate::state::AppState;
use crate::window;
use talkam_core::WriteIn;
use tauri::image::Image;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, Wry};

const TRAY_ID: &str = "talk-am";
const WRITE_IN: [(WriteIn, &str); 6] = [
    (WriteIn::Spoken, "As I spoke"),
    (WriteIn::En, "English"),
    (WriteIn::Pcm, "Pidgin"),
    (WriteIn::Yo, "Yorùbá"),
    (WriteIn::Ha, "Hausa"),
    (WriteIn::Ig, "Igbo"),
];

fn menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let settings = app.state::<AppState>().settings();
    let keys = settings.hold_key.label().map(str::to_owned).unwrap_or_else(|| key_names(&settings.dictate_shortcut));
    let hint = MenuItem::with_id(app, "hint", format!("Hold {keys} to talk"), false, None::<&str>)?;
    let open = MenuItem::with_id(app, "open", "Open Talk Am", true, None::<&str>)?;
    let languages: Vec<CheckMenuItem<Wry>> = WRITE_IN
        .iter()
        .enumerate()
        .map(|(i, (value, label))| CheckMenuItem::with_id(app, format!("write:{i}"), *label, true, settings.write_in == *value, None::<&str>))
        .collect::<tauri::Result<_>>()?;
    let refs: Vec<&dyn tauri::menu::IsMenuItem<Wry>> = languages.iter().map(|i| i as &dyn tauri::menu::IsMenuItem<Wry>).collect();
    let write_in = Submenu::with_items(app, "Write it in", true, &refs)?;
    let quit = MenuItem::with_id(app, "quit", "Quit Talk Am", true, None::<&str>)?;
    Menu::with_items(
        app,
        &[&hint, &PredefinedMenuItem::separator(app)?, &open, &write_in, &PredefinedMenuItem::separator(app)?, &quit],
    )
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let icon = Image::from_bytes(include_bytes!("../icons/tray.png"))?;
    TrayIconBuilder::with_id(TRAY_ID)
        .icon_templated(icon)
        .tooltip("Talk Am")
        .menu(&menu(app)?)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            match id {
                "open" => window::show_main(app),
                "quit" => app.exit(0),
                _ => {
                    if let Some(index) = id.strip_prefix("write:").and_then(|i| i.parse::<usize>().ok()) {
                        let state = app.state::<AppState>();
                        let mut settings = state.settings();
                        settings.write_in = WRITE_IN[index].0;
                        if state.save_settings(settings.clone()).is_ok() {
                            let _ = app.emit("settings", settings);
                        }
                        refresh(app);
                    }
                }
            }
        })
        .build(app)?;
    Ok(())
}

/// Rebuilds the menu so its checkmarks and shortcut hint match the settings.
pub fn refresh(app: &AppHandle) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY_ID), menu(app)) {
        let _ = tray.set_menu(Some(menu));
    }
}

/// "Alt+Space" as the keys are printed on the keyboard: "Option + Space" on a Mac.
fn key_names(shortcut: &str) -> String {
    shortcut
        .split('+')
        .map(|key| match key {
            "Alt" if cfg!(target_os = "macos") => "Option",
            "Super" if cfg!(target_os = "macos") => "Cmd",
            "Ctrl" if cfg!(target_os = "macos") => "Control",
            "Super" => "Win",
            other => other,
        })
        .collect::<Vec<_>>()
        .join(" + ")
}
