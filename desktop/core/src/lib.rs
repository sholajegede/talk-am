//! The Talk Am dictation engine.
//!
//! Plotweaver hears the speech, with English, Pidgin, Yorùbá, Hausa and Igbo mixed in one
//! sentence. A language model of the user's choice turns it into the text they meant to
//! write, and Plotweaver translates when they want it in another Nigerian language.

mod error;
mod languages;
mod live;
mod model;
mod pipeline;
mod plotweaver;
mod prompts;
mod snippets;
mod speech;
mod styles;
mod wav;

pub use error::Error;
pub use languages::{Language, WriteIn};
pub use live::{transcribe_live, LiveText};
pub use model::{list_models, Model, Provider, PROVIDERS};
pub use pipeline::{command, dictate, write_document, Command, Dictation, DictationInput, DocumentChange, DocumentInput, Replacement};
pub use plotweaver::{Plotweaver, Transcript};
pub use speech::{guess_language, read_aloud, READ_LIMIT};
pub use snippets::{match_snippet, Snippet};
pub use styles::{style_for_app, AppStyle, Style};
pub use wav::{encode_wav, resample_to_16k, SAMPLE_RATE};

pub type Result<T> = std::result::Result<T, Error>;
