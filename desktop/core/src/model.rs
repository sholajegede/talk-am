use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::time::Duration;

/// Enough for ten minutes of speech written out, for the Write space.
const MAX_TOKENS: u32 = 4000;
const ANTHROPIC_VERSION: &str = "2023-06-01";

/// A provider the person can bring their own key for.
#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Provider {
    pub id: &'static str,
    pub name: &'static str,
    pub base_url: &'static str,
    pub default_model: Option<&'static str>,
    pub needs_key: bool,
    pub key_url: Option<&'static str>,
}

pub const PROVIDERS: &[Provider] = &[
    Provider { id: "anthropic", name: "Anthropic", base_url: "https://api.anthropic.com/v1", default_model: Some("claude-haiku-5-5"), needs_key: true, key_url: Some("https://console.anthropic.com/settings/keys") },
    Provider { id: "openai", name: "OpenAI", base_url: "https://api.openai.com/v1", default_model: None, needs_key: true, key_url: Some("https://platform.openai.com/api-keys") },
    Provider { id: "openrouter", name: "OpenRouter", base_url: "https://openrouter.ai/api/v1", default_model: None, needs_key: true, key_url: Some("https://openrouter.ai/keys") },
    Provider { id: "gemini", name: "Google Gemini", base_url: "https://generativelanguage.googleapis.com/v1beta/openai", default_model: None, needs_key: true, key_url: Some("https://aistudio.google.com/apikey") },
    Provider { id: "groq", name: "Groq", base_url: "https://api.groq.com/openai/v1", default_model: None, needs_key: true, key_url: Some("https://console.groq.com/keys") },
    Provider { id: "ollama", name: "Ollama on this computer", base_url: "http://localhost:11434/v1", default_model: None, needs_key: false, key_url: None },
    Provider { id: "custom", name: "Other OpenAI-compatible", base_url: "", default_model: None, needs_key: false, key_url: None },
];

/// The model that writes. `None` skips the cleanup and pastes what Plotweaver heard.
#[derive(Debug, Clone)]
pub enum Model {
    None,
    Anthropic { key: String, model: String, base_url: String },
    OpenAiCompatible { name: String, key: String, model: String, base_url: String },
}

impl Model {
    pub fn from_settings(provider: &str, key: &str, model: &str, base_url: &str) -> Model {
        let preset = PROVIDERS.iter().find(|p| p.id == provider);
        let base = if base_url.trim().is_empty() { preset.map_or("", |p| p.base_url) } else { base_url.trim() };
        let base = base.trim_end_matches('/').to_owned();
        let model = if model.trim().is_empty() { preset.and_then(|p| p.default_model).unwrap_or("").to_owned() } else { model.trim().to_owned() };
        match provider {
            "none" | "" => Model::None,
            "anthropic" => Model::Anthropic { key: key.trim().to_owned(), model, base_url: base },
            other => Model::OpenAiCompatible {
                name: preset.map_or(other, |p| p.name).to_owned(),
                key: key.trim().to_owned(),
                model,
                base_url: base,
            },
        }
    }

    pub fn is_none(&self) -> bool {
        matches!(self, Model::None)
    }

    fn name(&self) -> String {
        match self {
            Model::None => "No model".into(),
            Model::Anthropic { .. } => "Anthropic".into(),
            Model::OpenAiCompatible { name, .. } => name.clone(),
        }
    }

    pub async fn complete(&self, system: &str, prompt: &str) -> Result<String> {
        let name = self.name();
        let fail = |message: String| Error::Model { provider: name.clone(), message };
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .build()
            .map_err(|_| Error::Network(name.clone()))?;

        let request = match self {
            Model::None => return Ok(prompt.to_owned()),
            Model::Anthropic { key, model, base_url } => {
                if model.is_empty() {
                    return Err(fail("choose a model in Settings".into()));
                }
                client
                    .post(format!("{base_url}/messages"))
                    .header("x-api-key", key)
                    .header("anthropic-version", ANTHROPIC_VERSION)
                    .json(&serde_json::json!({
                        "model": model,
                        "max_tokens": MAX_TOKENS,
                        "system": system,
                        "messages": [{ "role": "user", "content": prompt }],
                    }))
            }
            Model::OpenAiCompatible { key, model, base_url, .. } => {
                if model.is_empty() || base_url.is_empty() {
                    return Err(fail("choose a model in Settings".into()));
                }
                let mut request = client
                    .post(format!("{base_url}/chat/completions"))
                    .header("HTTP-Referer", "https://github.com/sholajegede/talk-am")
                    .header("X-Title", "Talk Am")
                    .json(&serde_json::json!({
                        "model": model,
                        "max_tokens": MAX_TOKENS,
                        "messages": [
                            { "role": "system", "content": system },
                            { "role": "user", "content": prompt },
                        ],
                    }));
                if !key.is_empty() {
                    request = request.bearer_auth(key);
                }
                request
            }
        };

        let response = request.send().await.map_err(|_| Error::Network(name.clone()))?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(|_| Error::Network(name.clone()))?;
        if !(200..300).contains(&status) {
            return Err(fail(Error::from_status(status, &body)));
        }
        let value: serde_json::Value = serde_json::from_str(&body).map_err(|_| fail("unexpected reply".into()))?;
        let text = match self {
            Model::Anthropic { .. } => value["content"]
                .as_array()
                .map(|blocks| blocks.iter().filter_map(|b| b["text"].as_str()).collect::<String>()),
            _ => value.pointer("/choices/0/message/content").and_then(|c| c.as_str()).map(str::to_owned),
        };
        text.map(|t| t.trim().to_owned())
            .filter(|t| !t.is_empty())
            .ok_or_else(|| fail("the model returned nothing".into()))
    }
}

#[derive(Deserialize)]
struct ModelList {
    data: Vec<ModelId>,
}

#[derive(Deserialize)]
struct ModelId {
    id: String,
}

/// Lists the models a key can use, so nobody has to type a model name from memory.
pub async fn list_models(provider: &str, key: &str, base_url: &str) -> Result<Vec<String>> {
    let preset = PROVIDERS.iter().find(|p| p.id == provider);
    let base = if base_url.trim().is_empty() { preset.map_or("", |p| p.base_url) } else { base_url.trim() };
    let base = base.trim_end_matches('/');
    let name = preset.map_or(provider, |p| p.name).to_owned();
    if base.is_empty() {
        return Err(Error::Model { provider: name, message: "add the server address first".into() });
    }
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| Error::Network(name.clone()))?;
    let mut request = client.get(format!("{base}/models"));
    if provider == "anthropic" {
        request = request.header("x-api-key", key.trim()).header("anthropic-version", ANTHROPIC_VERSION);
    } else if !key.trim().is_empty() {
        request = request.bearer_auth(key.trim());
    }
    let response = request.send().await.map_err(|_| Error::Network(name.clone()))?;
    let status = response.status().as_u16();
    let body = response.text().await.map_err(|_| Error::Network(name.clone()))?;
    if !(200..300).contains(&status) {
        return Err(Error::Model { provider: name.clone(), message: Error::from_status(status, &body) });
    }
    let mut ids: Vec<String> = serde_json::from_str::<ModelList>(&body)
        .map_err(|_| Error::Model { provider: name, message: "unexpected reply".into() })?
        .data
        .into_iter()
        .map(|m| m.id.trim_start_matches("models/").to_owned())
        .collect();
    ids.sort();
    ids.dedup();
    Ok(ids)
}
