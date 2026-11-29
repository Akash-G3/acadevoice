# """Tiny local speech-to-text service. The Express backend posts audio here."""
# import os
# import tempfile
# import traceback

# from fastapi import FastAPI, File, HTTPException, UploadFile
# from faster_whisper import WhisperModel

# MODEL_SIZE = os.getenv("WHISPER_MODEL", "small")      # tiny | base | small | medium
# DEVICE = os.getenv("WHISPER_DEVICE", "cpu")           # cpu | cuda
# COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE", "int8")   # int8 is fastest on CPU
# # "en" is the most reliable for Indian-accented English. Use "hi" for Hindi,
# # or set WHISPER_LANGUAGE= (empty) to auto-detect (less reliable on short clips).
# LANGUAGE = os.getenv("WHISPER_LANGUAGE", "en") or None

# print(f"Loading Whisper model '{MODEL_SIZE}' (first run downloads it)...")
# model = WhisperModel(MODEL_SIZE, device=DEVICE, compute_type=COMPUTE_TYPE)
# print("Whisper ready.")

# app = FastAPI()


# @app.get("/health")
# def health():
#     return {"ok": True, "model": MODEL_SIZE}


# @app.post("/transcribe")
# def transcribe(file: UploadFile = File(...)):
#     suffix = os.path.splitext(file.filename or "")[1] or ".webm"
#     with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
#         tmp.write(file.file.read())
#         path = tmp.name
#     try:
#         segments, info = model.transcribe(
#             path, beam_size=5, vad_filter=True, language=LANGUAGE
#         )
#         text = " ".join(s.text.strip() for s in segments).strip()
#    except Exception as exc:
#     traceback.print_exc()
#     raise HTTPException(status_code=500, detail=str(exc))
#     finally:
#         os.remove(path)
#     return {"text": text, "language": info.language}


"""Tiny local speech-to-text service. The Express backend posts audio here."""

import os
import tempfile
import traceback

from fastapi import FastAPI, File, HTTPException, UploadFile
from faster_whisper import WhisperModel

MODEL_SIZE = os.getenv("WHISPER_MODEL", "small")  # tiny | base | small | medium
DEVICE = os.getenv("WHISPER_DEVICE", "cpu")  # cpu | cuda
COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE", "int8")  # int8 is fastest on CPU

# "en" for English, "hi" for Hindi, or empty for auto-detection.
LANGUAGE = os.getenv("WHISPER_LANGUAGE", "en") or None

print(f"Loading Whisper model '{MODEL_SIZE}' (first run downloads it)...")

model = WhisperModel(
    MODEL_SIZE,
    device=DEVICE,
    compute_type=COMPUTE_TYPE
)

print("Whisper ready.")

app = FastAPI()


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_SIZE}


@app.post("/transcribe")
def transcribe(file: UploadFile = File(...)):
    suffix = os.path.splitext(file.filename or "")[1] or ".webm"

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(file.file.read())
        path = tmp.name

    try:
        segments, info = model.transcribe(
            path,
            beam_size=5,
            vad_filter=True,
            language=LANGUAGE
        )

        text = " ".join(s.text.strip() for s in segments).strip()

    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(exc))

    finally:
        if os.path.exists(path):
            os.remove(path)

    return {
        "text": text,
        "language": info.language
    }
