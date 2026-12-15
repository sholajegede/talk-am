use futures_util::{SinkExt, StreamExt};
use std::sync::{Arc, Mutex};
use talkam_core::{transcribe_live, Plotweaver};
use tokio::net::TcpListener;
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::handshake::server::{Request, Response};
use tokio_tungstenite::tungstenite::Message;

/// A stand-in for Plotweaver's stream: checks the key, counts audio frames, and answers the
/// end of the audio with a partial and a final.
async fn fake_stream() -> (String, Arc<Mutex<(usize, Option<String>)>>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let seen = Arc::new(Mutex::new((0usize, None)));
    let record = seen.clone();
    tokio::spawn(async move {
        let (tcp, _) = listener.accept().await.unwrap();
        let key = Arc::new(Mutex::new(None));
        let key_seen = key.clone();
        let mut socket = tokio_tungstenite::accept_hdr_async(tcp, move |request: &Request, response: Response| {
            *key_seen.lock().unwrap() = request.headers().get("X-API-Key").map(|v| v.to_str().unwrap().to_owned());
            Ok(response)
        })
        .await
        .unwrap();
        record.lock().unwrap().1 = key.lock().unwrap().clone();
        while let Some(Ok(message)) = socket.next().await {
            match message {
                Message::Binary(frame) => record.lock().unwrap().0 += frame.len(),
                Message::Text(body) if body.contains("\"end\"") => {
                    let events = [
                        r#"{"event":"speech_started"}"#,
                        r#"{"event":"partial","text":"abeg send"}"#,
                        r#"{"event":"final","text":"abeg send am, ẹ jọ̀ọ́","language":"pcm","languages":["pcm","yo"]}"#,
                    ];
                    for event in events {
                        socket.send(Message::Text(event.into())).await.unwrap();
                    }
                }
                _ => {}
            }
        }
    });
    (format!("http://{address}/v1"), seen)
}

#[tokio::test]
async fn streams_audio_and_collects_the_transcript() {
    let (base, seen) = fake_stream().await;
    let plotweaver = Plotweaver::with_base_url("pw-key", base).unwrap();
    let (audio, receiver) = mpsc::channel(16);
    let shown = Arc::new(Mutex::new(Vec::new()));
    let shown_by_callback = shown.clone();

    let task = tokio::spawn(async move {
        transcribe_live(&plotweaver, &[], receiver, move |text| shown_by_callback.lock().unwrap().push(text.display())).await
    });
    for _ in 0..5 {
        audio.send(vec![0u8; 1000]).await.unwrap();
    }
    drop(audio);

    let transcript = task.await.unwrap().unwrap();
    assert_eq!(transcript.text, "abeg send am, ẹ jọ̀ọ́");
    assert_eq!(transcript.languages, vec!["pcm", "yo"]);
    assert_eq!(*shown.lock().unwrap(), vec!["abeg send", "abeg send am, ẹ jọ̀ọ́"]);
    let (bytes, key) = seen.lock().unwrap().clone();
    assert_eq!(bytes, 5000);
    assert_eq!(key.as_deref(), Some("pw-key"));
}
