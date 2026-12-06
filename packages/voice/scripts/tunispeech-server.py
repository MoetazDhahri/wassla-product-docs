"""Optional local TuniSpeech HTTP helper for consensus STT.

Install:
    python -m pip install torch transformers soundfile numpy

Run:
    python scripts/tunispeech-server.py --model path/to/whisper-tunisian-dialect

Then point HttpSpeechProvider at http://127.0.0.1:8765/transcribe.
"""

import argparse
import io
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor

LOCK = threading.Lock()
PROCESSOR = None
MODEL = None


def load_audio(payload: bytes) -> np.ndarray:
    audio, rate = sf.read(io.BytesIO(payload))
    audio = np.asarray(audio, dtype="float32").reshape(-1)
    if rate != 16000:
        target = int(len(audio) * 16000 / rate)
        audio = np.interp(
            np.linspace(0, len(audio) - 1, target),
            np.arange(len(audio)),
            audio,
        ).astype("float32")
    return audio


def transcribe(payload: bytes) -> str:
    audio = load_audio(payload)
    inputs = PROCESSOR(audio, sampling_rate=16000, return_tensors="pt")
    with LOCK, torch.no_grad():
        generated = MODEL.generate(
            inputs.input_features,
            language="ar",
            task="transcribe",
            max_new_tokens=225,
        )
    return PROCESSOR.batch_decode(generated, skip_special_tokens=True)[0].strip()


class Handler(BaseHTTPRequestHandler):
    def _json(self, status: int, body: dict) -> None:
        encoded = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self) -> None:
        if self.path == "/health":
            self._json(200, {"ok": True, "provider": "tunispeech-local"})
            return
        self._json(404, {"error": "not found"})

    def do_POST(self) -> None:
        if self.path != "/transcribe":
            self._json(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            self._json(400, {"error": "empty audio"})
            return
        payload = self.rfile.read(length)
        try:
            text = transcribe(payload)
        except Exception as error:  # noqa: BLE001
            self._json(500, {"error": str(error)})
            return
        if not text:
            self._json(422, {"error": "no speech recognized"})
            return
        self._json(
            200,
            {"text": text, "confidence": 1, "provider": "tunispeech-local"},
        )

    def log_message(self, format: str, *args) -> None:  # noqa: A002
        return


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()

    model_path = Path(args.model)
    global PROCESSOR, MODEL
    PROCESSOR = WhisperProcessor.from_pretrained(model_path)
    MODEL = WhisperForConditionalGeneration.from_pretrained(
        model_path, torch_dtype=torch.float32
    )
    MODEL.eval()

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"TuniSpeech helper on http://{args.host}:{args.port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
