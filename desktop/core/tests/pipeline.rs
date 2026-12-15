use serde_json::json;
use talkam_core::{command, dictate, DictationInput, Model, Plotweaver, Snippet, Style, WriteIn};
use wiremock::matchers::{body_string_contains, header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

async fn plotweaver(server: &MockServer, text: &str, main: &str, languages: &[&str]) -> Plotweaver {
    Mock::given(method("POST"))
        .and(path("/v1/transcriptions"))
        .and(header("X-API-Key", "pw-key"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "text": text,
            "detected_language": main,
            "languages_detected": languages,
        })))
        .mount(server)
        .await;
    Plotweaver::with_base_url("pw-key", format!("{}/v1", server.uri())).unwrap()
}

async fn translations(server: &MockServer, from: &str, to: &str, reply: &str) {
    Mock::given(method("POST"))
        .and(path("/v1/translations"))
        .and(body_string_contains(format!("\"source_language\":\"{from}\"")))
        .and(body_string_contains(format!("\"target_language\":\"{to}\"")))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "translated_text": reply })))
        .mount(server)
        .await;
}

fn anthropic(server: &MockServer) -> Model {
    Model::from_settings("anthropic", "sk-test", "", &format!("{}/v1", server.uri()))
}

async fn anthropic_replies(server: &MockServer, must_contain: &str, reply: &str) {
    Mock::given(method("POST"))
        .and(path("/v1/messages"))
        .and(header("x-api-key", "sk-test"))
        .and(body_string_contains(must_contain))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "content": [{ "type": "text", "text": reply }],
        })))
        .mount(server)
        .await;
}

fn input(write_in: WriteIn) -> DictationInput {
    DictationInput { wav: vec![0; 100], heard: None, write_in, words: vec!["Adaeze".into()], snippets: vec![], style: Style::Casual }
}

#[tokio::test]
async fn keeps_the_mix_as_spoken() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "ehm abeg send am to adaeze ẹ jọ̀ọ́", "pcm", &["pcm", "yo"]).await;
    anthropic_replies(&server, "Do not translate", "Abeg, send am to Adaeze. Ẹ jọ̀ọ́.").await;

    let result = dictate(input(WriteIn::Spoken), &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "Abeg, send am to Adaeze. Ẹ jọ̀ọ́.");
    assert_eq!(result.languages, vec!["pcm", "yo"]);
}

#[tokio::test]
async fn uses_plotweaver_translation_as_a_guide_for_english() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "ẹ jọ̀ọ́ send the invoice", "yo", &["yo", "en"]).await;
    translations(&server, "yo", "en", "Please send the invoice").await;
    anthropic_replies(&server, "machine_translation", "Please send the invoice.").await;

    let result = dictate(input(WriteIn::En), &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "Please send the invoice.");
}

#[tokio::test]
async fn reaches_hausa_through_clean_english() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "abeg call me", "pcm", &["pcm"]).await;
    translations(&server, "pcm", "en", "Please call me").await;
    anthropic_replies(&server, "clear English", "Please call me.").await;
    translations(&server, "en", "ha", "Don Allah ka kira ni.").await;

    let result = dictate(input(WriteIn::Ha), &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "Don Allah ka kira ni.");
}

#[tokio::test]
async fn types_a_snippet_without_a_model() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "My account details.", "en", &["en"]).await;
    let mut request = input(WriteIn::Spoken);
    request.snippets = vec![Snippet { trigger: "my account details".into(), text: "GTBank 0123456789".into() }];

    let result = dictate(request, &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "GTBank 0123456789");
    assert_eq!(result.snippet.as_deref(), Some("my account details"));
}

#[tokio::test]
async fn pastes_what_plotweaver_heard_with_no_model() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "I don reach house.", "pcm", &["pcm"]).await;
    let result = dictate(input(WriteIn::Spoken), &pw, &Model::None).await.unwrap();
    assert_eq!(result.text, "I don reach house.");
}

#[tokio::test]
async fn works_with_openai_compatible_providers() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "abeg come", "pcm", &["pcm"]).await;
    Mock::given(method("POST"))
        .and(path("/v1/chat/completions"))
        .and(header("authorization", "Bearer or-key"))
        .and(body_string_contains("\"model\":\"some/model\""))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "choices": [{ "message": { "content": "Abeg, come." } }],
        })))
        .mount(&server)
        .await;
    let model = Model::from_settings("openrouter", "or-key", "some/model", &format!("{}/v1", server.uri()));

    let result = dictate(input(WriteIn::Spoken), &pw, &model).await.unwrap();
    assert_eq!(result.text, "Abeg, come.");
}

#[tokio::test]
async fn explains_a_rejected_key() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "hello", "en", &["en"]).await;
    Mock::given(method("POST"))
        .and(path("/v1/messages"))
        .respond_with(ResponseTemplate::new(401).set_body_json(json!({ "error": { "message": "invalid x-api-key" } })))
        .mount(&server)
        .await;

    let error = dictate(input(WriteIn::Spoken), &pw, &anthropic(&server)).await.unwrap_err();
    assert_eq!(error.to_string(), "Anthropic: your key was not accepted. Check it in Settings.");
}

#[tokio::test]
async fn command_translates_the_selection_with_plotweaver() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "translate am to Yorùbá", "pcm", &["pcm", "yo"]).await;
    anthropic_replies(&server, "selected_text", r#"{"translate_from":"en","translate_to":"yo","text":"Good morning"}"#).await;
    translations(&server, "en", "yo", "Ẹ kú àárọ̀").await;

    let result = command(vec![0; 100], None, Some("Good morning".into()), &[], &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "Ẹ kú àárọ̀");
    assert_eq!(result.instruction, "translate am to Yorùbá");
}

#[tokio::test]
async fn command_rewrites_the_selection() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "make it formal", "en", &["en"]).await;
    anthropic_replies(&server, "make it formal", r#"{"translate_from":null,"translate_to":null,"text":"Could you send it today?"}"#).await;

    let result = command(vec![0; 100], None, Some("send am today".into()), &[], &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "Could you send it today?");
}

#[tokio::test]
async fn command_needs_a_model() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "make it formal", "en", &["en"]).await;
    let error = command(vec![0; 100], None, None, &[], &pw, &Model::None).await.unwrap_err();
    assert!(error.to_string().contains("needs a model"));
}

#[tokio::test]
async fn uses_a_live_transcript_without_transcribing_again() {
    let server = MockServer::start().await;
    let pw = Plotweaver::with_base_url("pw-key", format!("{}/v1", server.uri())).unwrap();
    anthropic_replies(&server, "Do not translate", "Abeg, come.").await;
    let mut request = input(WriteIn::Spoken);
    request.heard = Some(talkam_core::Transcript { text: "abeg come".into(), main: Some("pcm".into()), languages: vec!["pcm".into()] });

    let result = dictate(request, &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(result.text, "Abeg, come.");
}

#[tokio::test]
async fn reads_english_aloud_in_yoruba() {
    let server = MockServer::start().await;
    let pw = Plotweaver::with_base_url("pw-key", format!("{}/v1", server.uri())).unwrap();
    translations(&server, "en", "yo", "Ẹ kú àárọ̀.").await;
    Mock::given(method("POST"))
        .and(path("/v1/speech"))
        .and(body_string_contains("\"language\":\"yo\""))
        .respond_with(ResponseTemplate::new(200).set_body_bytes(b"RIFFwav".to_vec()))
        .mount(&server)
        .await;

    let mut clips = Vec::new();
    talkam_core::read_aloud("Good morning.", talkam_core::Language::Yo, &pw, |clip| clips.push(clip)).await.unwrap();
    assert_eq!(clips, vec![b"RIFFwav".to_vec()]);
}

#[tokio::test]
async fn sends_whatsapp_notes_as_ogg() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/v1/transcriptions"))
        .and(body_string_contains("filename=\"note.ogg\""))
        .and(body_string_contains("audio/ogg"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "text": "I don reach", "detected_language": "pcm" })))
        .mount(&server)
        .await;
    let pw = Plotweaver::with_base_url("pw-key", format!("{}/v1", server.uri())).unwrap();
    let heard = pw.transcribe_file(vec![1, 2, 3], "note.opus", &[]).await.unwrap();
    assert_eq!(heard.text, "I don reach");
    assert_eq!(heard.languages, vec!["pcm"]);
}

fn document(body: &str) -> talkam_core::DocumentInput {
    talkam_core::DocumentInput {
        wav: vec![0; 100],
        heard: None,
        write_in: WriteIn::Spoken,
        words: vec![],
        snippets: vec![],
        style: Style::Draft,
        title: String::new(),
        body: body.into(),
    }
}

#[tokio::test]
async fn a_spoken_title_names_the_document_instead_of_being_written() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "okay so the title of this book is the curious mind", "en", &["en"]).await;
    anthropic_replies(&server, "none yet", r#"{"title": "The Curious Mind", "insert": "", "replace": []}"#).await;

    let change = talkam_core::write_document(document(""), &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(change.title.as_deref(), Some("The Curious Mind"));
    assert_eq!(change.insert, "");
}

#[tokio::test]
async fn edits_only_apply_to_text_that_is_in_the_document() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "delete the last sentence", "en", &["en"]).await;
    anthropic_replies(
        &server,
        "Bisi walked home.",
        r#"{"title": null, "insert": "", "replace": [{"find": " It rained.", "with": ""}, {"find": "Not there", "with": "x"}]}"#,
    )
    .await;

    let change = talkam_core::write_document(document("Bisi walked home. It rained."), &pw, &anthropic(&server)).await.unwrap();
    assert_eq!(change.replace, vec![talkam_core::Replacement { find: " It rained.".into(), with: String::new() }]);
}

#[tokio::test]
async fn without_a_model_the_words_go_in_as_heard() {
    let server = MockServer::start().await;
    let pw = plotweaver(&server, "Ṣé o ti jẹun?", "yo", &["yo"]).await;
    let none = Model::from_settings("none", "", "", "");

    let change = talkam_core::write_document(document(""), &pw, &none).await.unwrap();
    assert_eq!(change.insert, "Ṣé o ti jẹun?");
    assert!(change.title.is_none());
}
