use thiserror::Error;

/// Every message is written to be shown to the person as it is.
#[derive(Debug, Error)]
pub enum Error {
    #[error("Nothing heard. Hold the shortcut and talk.")]
    NothingHeard,
    #[error("Add your Plotweaver key in Settings.")]
    NoPlotweaverKey,
    #[error("Plotweaver: {0}")]
    Plotweaver(String),
    #[error("{provider}: {message}")]
    Model { provider: String, message: String },
    #[error("Could not reach {0}. Check your connection.")]
    Network(String),
}

impl Error {
    pub(crate) fn from_status(status: u16, body: &str) -> String {
        let detail = serde_json::from_str::<serde_json::Value>(body)
            .ok()
            .and_then(|v| {
                v.pointer("/error/message")
                    .or_else(|| v.pointer("/error"))
                    .or_else(|| v.pointer("/message"))
                    .or_else(|| v.pointer("/detail"))
                    .and_then(|m| m.as_str().map(str::to_owned))
            });
        match (status, detail) {
            (401 | 403, _) => "your key was not accepted. Check it in Settings.".into(),
            (429, _) => "too many requests right now. Try again in a moment.".into(),
            (_, Some(detail)) => detail,
            _ => format!("request failed ({status})"),
        }
    }
}
