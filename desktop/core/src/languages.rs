use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    En,
    Pcm,
    Yo,
    Ha,
    Ig,
}

impl Language {
    pub fn code(self) -> &'static str {
        match self {
            Language::En => "en",
            Language::Pcm => "pcm",
            Language::Yo => "yo",
            Language::Ha => "ha",
            Language::Ig => "ig",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Language::En => "English",
            Language::Pcm => "Pidgin",
            Language::Yo => "Yorùbá",
            Language::Ha => "Hausa",
            Language::Ig => "Igbo",
        }
    }

    pub fn from_code(code: &str) -> Option<Language> {
        match code {
            "en" => Some(Language::En),
            "pcm" => Some(Language::Pcm),
            "yo" => Some(Language::Yo),
            "ha" => Some(Language::Ha),
            "ig" => Some(Language::Ig),
            _ => None,
        }
    }
}

pub fn label_for(code: &str) -> String {
    Language::from_code(code).map_or_else(|| code.to_owned(), |l| l.label().to_owned())
}

/// `Spoken` keeps whatever mix the person spoke; a language writes everything in it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum WriteIn {
    #[default]
    Spoken,
    En,
    Pcm,
    Yo,
    Ha,
    Ig,
}

impl WriteIn {
    pub fn language(self) -> Option<Language> {
        match self {
            WriteIn::Spoken => None,
            WriteIn::En => Some(Language::En),
            WriteIn::Pcm => Some(Language::Pcm),
            WriteIn::Yo => Some(Language::Yo),
            WriteIn::Ha => Some(Language::Ha),
            WriteIn::Ig => Some(Language::Ig),
        }
    }
}
