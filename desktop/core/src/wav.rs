pub const SAMPLE_RATE: u32 = 16_000;

/// Averages each window of input samples into one output sample. Enough for speech.
pub fn resample_to_16k(input: &[f32], from: u32) -> Vec<f32> {
    if from <= SAMPLE_RATE {
        return input.to_vec();
    }
    let ratio = from as f64 / SAMPLE_RATE as f64;
    let length = (input.len() as f64 / ratio) as usize;
    (0..length)
        .map(|i| {
            let start = (i as f64 * ratio) as usize;
            let end = (((i + 1) as f64 * ratio) as usize).min(input.len());
            let window = &input[start..end.max(start + 1).min(input.len())];
            window.iter().sum::<f32>() / window.len().max(1) as f32
        })
        .collect()
}

/// 16-bit mono PCM WAV at 16 kHz, the format Plotweaver's transcription takes.
pub fn encode_wav(samples: &[f32]) -> Vec<u8> {
    let data_len = (samples.len() * 2) as u32;
    let mut out = Vec::with_capacity(44 + data_len as usize);
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + data_len).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&1u16.to_le_bytes());
    out.extend_from_slice(&SAMPLE_RATE.to_le_bytes());
    out.extend_from_slice(&(SAMPLE_RATE * 2).to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes());
    out.extend_from_slice(&16u16.to_le_bytes());
    out.extend_from_slice(b"data");
    out.extend_from_slice(&data_len.to_le_bytes());
    for sample in samples {
        let s = (sample.clamp(-1.0, 1.0) * i16::MAX as f32) as i16;
        out.extend_from_slice(&s.to_le_bytes());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resamples_48k_to_16k() {
        let input = vec![0.5f32; 48_000];
        let output = resample_to_16k(&input, 48_000);
        assert_eq!(output.len(), 16_000);
        assert!((output[100] - 0.5).abs() < 1e-6);
    }

    #[test]
    fn writes_a_wav_header() {
        let wav = encode_wav(&[0.0; 160]);
        assert_eq!(&wav[0..4], b"RIFF");
        assert_eq!(wav.len(), 44 + 320);
        assert_eq!(u32::from_le_bytes(wav[24..28].try_into().unwrap()), 16_000);
    }
}
