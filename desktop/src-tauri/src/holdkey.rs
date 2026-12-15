//! Hold one key to talk, the way Wispr Flow uses Fn. Global shortcuts need a modifier and a
//! key, so a single key is read from the keyboard directly: an event tap on macOS and a
//! low-level keyboard hook on Windows.

#![cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]

use crate::flow;
use crate::state::Mode;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::AppHandle;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HoldKey {
    Fn,
    RightOption,
    RightCommand,
    RightControl,
    RightAlt,
    Off,
}

impl HoldKey {
    pub fn default_for_platform() -> Self {
        if cfg!(target_os = "macos") {
            HoldKey::Fn
        } else if cfg!(windows) {
            HoldKey::RightControl
        } else {
            HoldKey::Off
        }
    }

    /// The key as it is printed on the keyboard, or None when holding one key is turned off.
    pub fn label(self) -> Option<&'static str> {
        match self {
            HoldKey::Fn => Some("Fn"),
            HoldKey::RightOption => Some("Right Option"),
            HoldKey::RightCommand => Some("Right Command"),
            HoldKey::RightControl => Some("Right Ctrl"),
            HoldKey::RightAlt => Some("Right Alt"),
            HoldKey::Off => None,
        }
    }

    fn id(self) -> u8 {
        self as u8
    }

    fn from_id(id: u8) -> Self {
        [HoldKey::Fn, HoldKey::RightOption, HoldKey::RightCommand, HoldKey::RightControl, HoldKey::RightAlt]
            .into_iter()
            .find(|k| k.id() == id)
            .unwrap_or(HoldKey::Off)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Press {
    Down(u32),
    Up(u32),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Start,
    Stop,
    /// Another key was pressed while holding, so the person meant a key combination, not talking.
    Cancel,
}

/// Turns raw key presses into hold-to-talk actions for one key.
#[derive(Default)]
pub struct Tracker {
    held: bool,
    combined: bool,
}

impl Tracker {
    pub fn on(&mut self, key: u32, press: Press) -> Option<Action> {
        match press {
            Press::Down(k) if k == key => {
                if self.held {
                    return None;
                }
                self.held = true;
                self.combined = false;
                Some(Action::Start)
            }
            Press::Up(k) if k == key && self.held => {
                self.held = false;
                (!self.combined).then_some(Action::Stop)
            }
            Press::Down(_) if self.held && !self.combined => {
                self.combined = true;
                Some(Action::Cancel)
            }
            _ => None,
        }
    }
}

static CHOSEN: AtomicU8 = AtomicU8::new(HoldKey::Off as u8);
static APP: OnceLock<AppHandle> = OnceLock::new();
static TRACKER: Mutex<Tracker> = Mutex::new(Tracker { held: false, combined: false });

pub fn set(key: HoldKey) {
    CHOSEN.store(key.id(), Ordering::Relaxed);
    *TRACKER.lock().unwrap() = Tracker::default();
}

fn chosen() -> HoldKey {
    HoldKey::from_id(CHOSEN.load(Ordering::Relaxed))
}

/// Called from the keyboard thread. The work happens on the main thread so the keyboard is never held up.
fn handle(code: Option<u32>, press: Press) {
    let Some(code) = code else { return };
    let Some(action) = TRACKER.lock().unwrap().on(code, press) else { return };
    let Some(app) = APP.get() else { return };
    let handle = app.clone();
    let _ = app.run_on_main_thread(move || match action {
        Action::Start => flow::pressed(&handle, Mode::Dictate),
        Action::Stop => flow::released(&handle, Mode::Dictate),
        Action::Cancel => flow::cancel(&handle),
    });
}

/// Starts listening for the chosen key. Safe to call once at startup; change the key with `set`.
pub fn start(app: &AppHandle, key: HoldKey) {
    set(key);
    if APP.set(app.clone()).is_err() {
        return;
    }
    std::thread::Builder::new().name("hold-key".into()).spawn(platform::listen).ok();
}

#[cfg(target_os = "macos")]
mod platform {
    use super::{chosen, handle, HoldKey, Press};
    use core_foundation::base::TCFType;
    use core_foundation::mach_port::CFMachPortRef;
    use core_foundation::runloop::{kCFRunLoopCommonModes, CFRunLoop};
    use core_graphics::event::{
        CGEventFlags, CGEventTap, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement, CGEventType,
        CallbackResult, EventField,
    };
    use std::sync::atomic::{AtomicPtr, Ordering};
    use std::time::Duration;

    const FN: u32 = 63;
    const RIGHT_OPTION: u32 = 61;
    const RIGHT_COMMAND: u32 = 54;
    const RIGHT_CONTROL: u32 = 62;
    // Device-dependent flag bits that tell the right-hand modifier from the left.
    const RIGHT_OPTION_BIT: u64 = 0x40;
    const RIGHT_COMMAND_BIT: u64 = 0x10;
    const RIGHT_CONTROL_BIT: u64 = 0x2000;

    extern "C" {
        fn CGEventTapEnable(tap: CFMachPortRef, enable: bool);
    }

    static TAP: AtomicPtr<std::ffi::c_void> = AtomicPtr::new(std::ptr::null_mut());

    fn target() -> Option<(u32, u64)> {
        match chosen() {
            HoldKey::Fn => Some((FN, CGEventFlags::CGEventFlagSecondaryFn.bits())),
            HoldKey::RightOption => Some((RIGHT_OPTION, RIGHT_OPTION_BIT)),
            HoldKey::RightCommand => Some((RIGHT_COMMAND, RIGHT_COMMAND_BIT)),
            HoldKey::RightControl => Some((RIGHT_CONTROL, RIGHT_CONTROL_BIT)),
            _ => None,
        }
    }

    /// Runs on its own thread for the life of the app. Creating the tap needs the Accessibility
    /// permission, so it waits until that is granted.
    pub fn listen() {
        loop {
            let tap = CGEventTap::new(
                CGEventTapLocation::HID,
                CGEventTapPlacement::HeadInsertEventTap,
                CGEventTapOptions::Default,
                vec![CGEventType::FlagsChanged, CGEventType::KeyDown],
                |_, kind, event| {
                    match kind {
                        CGEventType::TapDisabledByTimeout | CGEventType::TapDisabledByUserInput => {
                            let tap = TAP.load(Ordering::Relaxed);
                            if !tap.is_null() {
                                unsafe { CGEventTapEnable(tap as CFMachPortRef, true) };
                            }
                        }
                        CGEventType::KeyDown => {
                            let code = event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE) as u32;
                            handle(target().map(|(key, _)| key), Press::Down(code));
                        }
                        CGEventType::FlagsChanged => {
                            let code = event.get_integer_value_field(EventField::KEYBOARD_EVENT_KEYCODE) as u32;
                            let Some((key, bit)) = target() else { return CallbackResult::Keep };
                            let flags = event.get_flags().bits();
                            let press = if code == key {
                                if flags & bit != 0 { Press::Down(code) } else { Press::Up(code) }
                            } else if flags & (code_bit(code)) != 0 {
                                Press::Down(code)
                            } else {
                                Press::Up(code)
                            };
                            handle(Some(key), press);
                        }
                        _ => {}
                    }
                    CallbackResult::Keep
                },
            );
            let Ok(tap) = tap else {
                std::thread::sleep(Duration::from_secs(2));
                continue;
            };
            TAP.store(tap.mach_port().as_concrete_TypeRef() as *mut _, Ordering::Relaxed);
            let Ok(source) = tap.mach_port().create_runloop_source(0) else { return };
            CFRunLoop::get_current().add_source(&source, unsafe { kCFRunLoopCommonModes });
            tap.enable();
            CFRunLoop::run_current();
            return;
        }
    }

    /// The flag a modifier key sets while it is down, so other modifiers count as key presses.
    fn code_bit(code: u32) -> u64 {
        match code {
            56 | 60 => CGEventFlags::CGEventFlagShift.bits(),
            59 | 62 => CGEventFlags::CGEventFlagControl.bits(),
            58 | 61 => CGEventFlags::CGEventFlagAlternate.bits(),
            55 | 54 => CGEventFlags::CGEventFlagCommand.bits(),
            57 => CGEventFlags::CGEventFlagAlphaShift.bits(),
            FN => CGEventFlags::CGEventFlagSecondaryFn.bits(),
            _ => 0,
        }
    }
}

#[cfg(windows)]
mod platform {
    use super::{chosen, handle, HoldKey, Press};
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{VK_RCONTROL, VK_RMENU};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetMessageW, SetWindowsHookExW, HC_ACTION, KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL, WM_KEYDOWN,
        WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    fn target() -> Option<u32> {
        match chosen() {
            HoldKey::RightControl => Some(VK_RCONTROL as u32),
            HoldKey::RightAlt => Some(VK_RMENU as u32),
            _ => None,
        }
    }

    unsafe extern "system" fn hook(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code == HC_ACTION as i32 {
            let key = unsafe { &*(lparam as *const KBDLLHOOKSTRUCT) };
            let press = match wparam as u32 {
                WM_KEYDOWN | WM_SYSKEYDOWN => Some(Press::Down(key.vkCode)),
                WM_KEYUP | WM_SYSKEYUP => Some(Press::Up(key.vkCode)),
                _ => None,
            };
            if let Some(press) = press {
                handle(target(), press);
            }
        }
        unsafe { CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam) }
    }

    /// Runs on its own thread for the life of the app; the hook needs a message loop on it.
    pub fn listen() {
        unsafe {
            let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(hook), GetModuleHandleW(std::ptr::null()), 0);
            if hook.is_null() {
                return;
            }
            let mut message: MSG = std::mem::zeroed();
            while GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) > 0 {}
        }
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
mod platform {
    pub fn listen() {}
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: u32 = 63;

    #[test]
    fn hold_starts_and_release_stops() {
        let mut t = Tracker::default();
        assert_eq!(t.on(KEY, Press::Down(KEY)), Some(Action::Start));
        assert_eq!(t.on(KEY, Press::Down(KEY)), None);
        assert_eq!(t.on(KEY, Press::Up(KEY)), Some(Action::Stop));
    }

    #[test]
    fn another_key_while_holding_cancels() {
        let mut t = Tracker::default();
        t.on(KEY, Press::Down(KEY));
        assert_eq!(t.on(KEY, Press::Down(123)), Some(Action::Cancel));
        assert_eq!(t.on(KEY, Press::Down(124)), None);
        assert_eq!(t.on(KEY, Press::Up(KEY)), None);
        assert_eq!(t.on(KEY, Press::Down(KEY)), Some(Action::Start));
    }

    #[test]
    fn other_keys_alone_do_nothing() {
        let mut t = Tracker::default();
        assert_eq!(t.on(KEY, Press::Down(4)), None);
        assert_eq!(t.on(KEY, Press::Up(4)), None);
        assert_eq!(t.on(KEY, Press::Up(KEY)), None);
    }

    #[test]
    fn ids_round_trip() {
        for key in [HoldKey::Fn, HoldKey::RightOption, HoldKey::RightCommand, HoldKey::RightControl, HoldKey::RightAlt, HoldKey::Off] {
            assert_eq!(HoldKey::from_id(key.id()), key);
        }
    }
}
