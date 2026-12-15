use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{FromSample, Sample, SizedSample};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use talkam_core::resample_to_16k;

pub const MAX_SECONDS: u64 = 120;

enum Message {
    Start(mpsc::Sender<Result<(), String>>),
    Stop(mpsc::Sender<Vec<f32>>),
}

/// Records the default microphone on its own thread, because audio streams can't move
/// between threads on every platform. Hands back 16 kHz mono samples.
pub struct Recorder {
    tx: mpsc::Sender<Message>,
    level: Arc<AtomicU32>,
}

impl Recorder {
    pub fn new() -> Self {
        let (tx, rx) = mpsc::channel::<Message>();
        let level = Arc::new(AtomicU32::new(0));
        let shared_level = level.clone();
        std::thread::Builder::new()
            .name("talk-am-audio".into())
            .spawn(move || {
                let samples = Arc::new(Mutex::new(Vec::<f32>::new()));
                let mut stream: Option<cpal::Stream> = None;
                let mut rate = 16_000;
                for message in rx {
                    match message {
                        Message::Start(reply) => {
                            drop(stream.take());
                            samples.lock().unwrap().clear();
                            let result = open(samples.clone(), shared_level.clone()).map(|(s, r)| {
                                rate = r;
                                stream = Some(s);
                            });
                            let _ = reply.send(result);
                        }
                        Message::Stop(reply) => {
                            drop(stream.take());
                            shared_level.store(0, Ordering::Relaxed);
                            let recorded = std::mem::take(&mut *samples.lock().unwrap());
                            let _ = reply.send(resample_to_16k(&recorded, rate));
                        }
                    }
                }
            })
            .expect("audio thread starts");
        Self { tx, level }
    }

    pub fn start(&self) -> Result<(), String> {
        let (reply, answer) = mpsc::channel();
        self.tx.send(Message::Start(reply)).map_err(|_| "The microphone stopped working.")?;
        answer.recv().map_err(|_| "The microphone stopped working.".to_string())?
    }

    pub fn stop(&self) -> Vec<f32> {
        let (reply, answer) = mpsc::channel();
        if self.tx.send(Message::Stop(reply)).is_err() {
            return Vec::new();
        }
        answer.recv().unwrap_or_default()
    }

    /// Loudness of the latest audio, 0 to 1.
    pub fn level(&self) -> f32 {
        f32::from_bits(self.level.load(Ordering::Relaxed))
    }
}

fn open(samples: Arc<Mutex<Vec<f32>>>, level: Arc<AtomicU32>) -> Result<(cpal::Stream, u32), String> {
    let device = cpal::default_host()
        .default_input_device()
        .ok_or("No microphone found. Plug one in or pick one in your system settings.")?;
    let config = device
        .default_input_config()
        .map_err(|_| "Talk Am can't use the microphone. Allow it in your system settings.")?;
    let rate = config.sample_rate().0;
    let channels = config.channels() as usize;
    let limit = rate as usize * MAX_SECONDS as usize;
    let stream_config: cpal::StreamConfig = config.clone().into();

    let stream = match config.sample_format() {
        cpal::SampleFormat::F32 => build::<f32>(&device, &stream_config, channels, limit, samples, level),
        cpal::SampleFormat::I16 => build::<i16>(&device, &stream_config, channels, limit, samples, level),
        cpal::SampleFormat::U16 => build::<u16>(&device, &stream_config, channels, limit, samples, level),
        cpal::SampleFormat::I32 => build::<i32>(&device, &stream_config, channels, limit, samples, level),
        _ => return Err("This microphone's audio format isn't supported.".into()),
    }
    .map_err(|_| "Talk Am can't use the microphone. Allow it in your system settings.")?;
    stream.play().map_err(|_| "The microphone would not start.")?;
    Ok((stream, rate))
}

fn build<T>(
    device: &cpal::Device,
    config: &cpal::StreamConfig,
    channels: usize,
    limit: usize,
    samples: Arc<Mutex<Vec<f32>>>,
    level: Arc<AtomicU32>,
) -> Result<cpal::Stream, cpal::BuildStreamError>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    device.build_input_stream(
        config,
        move |data: &[T], _| {
            let mut sum = 0.0f32;
            let mut mono = Vec::with_capacity(data.len() / channels.max(1));
            for frame in data.chunks(channels.max(1)) {
                let value = frame.iter().map(|s| f32::from_sample(*s)).sum::<f32>() / frame.len() as f32;
                sum += value * value;
                mono.push(value);
            }
            if !mono.is_empty() {
                let rms = (sum / mono.len() as f32).sqrt();
                level.store((rms * 6.0).min(1.0).to_bits(), Ordering::Relaxed);
            }
            let mut buffer = samples.lock().unwrap();
            if buffer.len() < limit {
                buffer.extend(mono);
            }
        },
        |error| eprintln!("microphone error: {error}"),
        None,
    )
}
