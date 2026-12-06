"""Provisional Tunisian ASR benchmark on public data.

This is not P4-014 acceptance. It uses public research data and a CC BY-NC
model to estimate whether the free local option is viable.

Install:
    python -m pip install torch transformers soundfile jiwer numpy

Run:
    python scripts/provisional-public-benchmark.py \
      --model path/to/whisper-tunisian-dialect \
      --data path/to/TunSwitchCS \
      --limit 20
"""

import argparse
import csv
import time
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from jiwer import cer, wer
from transformers import WhisperForConditionalGeneration, WhisperProcessor


def load_audio(path: Path) -> np.ndarray:
    audio, rate = sf.read(path)
    audio = np.asarray(audio, dtype="float32").reshape(-1)
    if rate != 16000:
        target = int(len(audio) * 16000 / rate)
        audio = np.interp(
            np.linspace(0, len(audio) - 1, target),
            np.arange(len(audio)),
            audio,
        ).astype("float32")
    return audio


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--data", required=True)
    parser.add_argument("--limit", type=int, default=20)
    args = parser.parse_args()

    model_path = Path(args.model)
    data_path = Path(args.data)
    processor = WhisperProcessor.from_pretrained(model_path)
    model = WhisperForConditionalGeneration.from_pretrained(
        model_path, torch_dtype=torch.float32
    )
    model.eval()

    rows = []
    with (data_path / "test.csv").open(encoding="utf-8") as handle:
        for row in csv.DictReader(handle):
            rows.append(row)
            if len(rows) >= args.limit:
                break

    references = []
    hypotheses = []
    started = time.perf_counter()
    for index, row in enumerate(rows, 1):
        audio = load_audio(data_path / f"{row['ID']}.wav")
        inputs = processor(audio, sampling_rate=16000, return_tensors="pt")
        with torch.no_grad():
            generated = model.generate(
                inputs.input_features,
                language="ar",
                task="transcribe",
                max_new_tokens=225,
            )
        text = processor.batch_decode(generated, skip_special_tokens=True)[0].strip()
        references.append(row["wrd"])
        hypotheses.append(text)
        print(f"{index}/{len(rows)} {row['ID']}", flush=True)

    print(f"WER: {wer(references, hypotheses):.4f}")
    print(f"CER: {cer(references, hypotheses):.4f}")
    print(f"seconds: {time.perf_counter() - started:.1f}")


if __name__ == "__main__":
    main()
