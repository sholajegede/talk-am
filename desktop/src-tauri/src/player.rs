use rodio::{Decoder, OutputStream, Sink};
use std::io::Cursor;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::time::Duration;

enum Message {
    Play(Vec<u8>),
    Stop,
}

/// Plays WAV clips one after another on its own thread, because audio output can't move
/// between threads on every platform.
pub struct Player {
    tx: mpsc::Sender<Message>,
    busy: Arc<AtomicBool>,
}

impl Player {
    pub fn new() -> Self {
        let (tx, rx) = mpsc::channel::<Message>();
        let busy = Arc::new(AtomicBool::new(false));
        let thread_busy = busy.clone();
        std::thread::Builder::new()
            .name("talk-am-player".into())
            .spawn(move || {
                let Ok((_stream, handle)) = OutputStream::try_default() else { return };
                let mut sink = Sink::try_new(&handle).ok();
                loop {
                    match rx.recv_timeout(Duration::from_millis(100)) {
                        Ok(Message::Play(clip)) => {
                            if let (Some(sink), Ok(source)) = (&sink, Decoder::new(Cursor::new(clip))) {
                                sink.append(source);
                            }
                        }
                        Ok(Message::Stop) => {
                            if let Some(old) = sink.take() {
                                old.stop();
                            }
                            sink = Sink::try_new(&handle).ok();
                        }
                        Err(mpsc::RecvTimeoutError::Timeout) => {}
                        Err(mpsc::RecvTimeoutError::Disconnected) => break,
                    }
                    thread_busy.store(sink.as_ref().is_some_and(|s| !s.empty()), Ordering::Relaxed);
                }
            })
            .expect("player thread starts");
        Self { tx, busy }
    }

    pub fn play(&self, clip: Vec<u8>) {
        self.busy.store(true, Ordering::Relaxed);
        let _ = self.tx.send(Message::Play(clip));
    }

    pub fn stop(&self) {
        let _ = self.tx.send(Message::Stop);
    }

    pub fn busy(&self) -> bool {
        self.busy.load(Ordering::Relaxed)
    }
}
