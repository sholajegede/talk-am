use serde::Deserialize;
use std::sync::OnceLock;

/// Shared with the website, so the desktop app and the web demo write the same way.
const SOURCE: &str = include_str!("../../../web/lib/prompts.json");

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Prompts {
    pub rules: String,
    pub keep_mix: String,
    pub english: String,
    pub guide: String,
    pub spelling: String,
    pub styles: Styles,
    pub command: String,
    pub document: String,
}

#[derive(Deserialize)]
pub struct Styles {
    pub casual: String,
    pub polished: String,
    pub technical: String,
    pub journal: String,
    pub draft: String,
    pub notes: String,
    pub letter: String,
}

pub fn prompts() -> &'static Prompts {
    static PROMPTS: OnceLock<Prompts> = OnceLock::new();
    PROMPTS.get_or_init(|| serde_json::from_str(SOURCE).expect("web/lib/prompts.json is valid"))
}
