"""Generate pt-BR narration and export Whisper word timestamps on the CPU."""

import argparse
import json
from pathlib import Path
import subprocess
import wave


def synthesize(args):
    import numpy as np
    import torch
    from kokoro import KModel, KPipeline

    torch.set_num_threads(2)
    model_options = {}
    if args.model_dir:
        model_options = {
            "config": str(args.model_dir / "config.json"),
            "model": str(args.model_dir / "kokoro-v1_0.pth"),
        }
    repo = "hexgrad/Kokoro-82M"
    model = KModel(repo_id=repo, **model_options)
    pipeline = KPipeline(lang_code="p", repo_id=repo, model=model, device="cpu")
    voice = str(args.model_dir / "voices" / f"{args.voice}.pt") if args.model_dir else args.voice
    spoken = args.input.read_text(encoding="utf-8").strip()
    with torch.inference_mode():
        chunks = [result.audio.numpy() for result in pipeline(spoken, voice=voice, speed=args.speed)
                  if result.audio is not None]
    if not chunks:
        raise ValueError("O roteiro não gerou áudio.")
    samples = np.concatenate(chunks)
    pcm = (samples.clip(-1, 1) * 32767).astype("<i2")
    with wave.open(str(args.output), "wb") as out:
        out.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        out.writeframes(pcm.tobytes())
    print(f"Kokoro / {args.voice} / CPU: {len(pcm) / 24000:.3f} s")


def transcribe(args):
    import numpy as np
    from faster_whisper import WhisperModel

    model = WhisperModel(args.model, device="cpu", compute_type="int8", cpu_threads=2)
    raw = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-threads", "1", "-i", str(args.input),
        "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-",
    ])
    audio = np.frombuffer(raw, dtype="<f4")
    segments, info = model.transcribe(audio, language="pt", word_timestamps=True,
                                      beam_size=5, condition_on_previous_text=False)
    words = [
        {"text": word.word.strip(), "start": round(word.start, 3), "end": round(word.end, 3),
         "probability": round(word.probability, 4)}
        for segment in segments for word in segment.words or []
        if word.word.strip() and word.start < word.end
    ]
    if not words:
        raise ValueError("A transcrição não retornou palavras com duração positiva.")
    data = {"language": info.language, "duration": round(info.duration, 3), "words": words}
    args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Faster Whisper / CPU INT8: {len(words)} palavras em {info.duration:.3f} s de áudio")
    print(" ".join(word["text"] for word in words))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    modes = cli.add_subparsers(required=True)
    tts = modes.add_parser("synthesize")
    tts.add_argument("--model-dir", type=Path)
    tts.add_argument("--voice", default="pf_dora", choices=("pf_dora", "pm_alex", "pm_santa"))
    tts.add_argument("--speed", type=float, default=1.0)
    tts.set_defaults(run=synthesize)
    asr = modes.add_parser("transcribe")
    asr.add_argument("--model", default="tiny", help="Modelo multilíngue ou diretório CTranslate2")
    asr.set_defaults(run=transcribe)
    for mode in (tts, asr):
        mode.add_argument("input", type=Path)
        mode.add_argument("output", type=Path)
    args = cli.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
