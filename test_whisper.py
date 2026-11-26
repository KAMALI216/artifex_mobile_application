import whisper

print("Loading Whisper...")

model = whisper.load_model("base")

print("Whisper ready!")

result = model.transcribe(
    "sample_audio.mp4",
    language="ta",
    fp16=False
)

print("\nRecognized Speech:")
print(result["text"])