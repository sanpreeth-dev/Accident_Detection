"""
FastAPI backend for Accident Detection.
Provides endpoints to upload a video and stream detection results via SSE.
"""

import os
import json
import uuid
import shutil
import asyncio
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse
from pydantic import BaseModel

from processor import process_video
from notifier import send_accident_notification

app = FastAPI(title="Accident Detection API")

# CORS – allow the React dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)


@app.post("/api/upload")
async def upload_video(file: UploadFile = File(...)):
    """Accept a video upload and return a job_id for streaming results."""
    if not file.filename.lower().endswith((".mp4", ".avi", ".mov", ".mkv")):
        raise HTTPException(status_code=400, detail="Unsupported video format.")

    job_id = str(uuid.uuid4())
    dest = UPLOAD_DIR / f"{job_id}.mp4"

    with open(dest, "wb") as buf:
        shutil.copyfileobj(file.file, buf)

    return {"job_id": job_id, "filename": file.filename}


@app.get("/api/stream/{job_id}")
async def stream_results(job_id: str, every_n: int = 5, confidence: float = 0.65):
    """
    Server-Sent Events endpoint.
    Streams frame-by-frame detection results for a previously uploaded video.
    """
    video_path = UPLOAD_DIR / f"{job_id}.mp4"
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Video not found.")

    queue = asyncio.Queue()

    def _run_processing():
        """Run the sync generator in a thread, pushing results to the queue."""
        for result in process_video(str(video_path), every_n, confidence):
            asyncio.run_coroutine_threadsafe(queue.put(result), loop)
        # Signal that processing is done
        asyncio.run_coroutine_threadsafe(queue.put(None), loop)

    loop = asyncio.get_event_loop()

    async def event_generator():
        # Start processing in a background thread
        loop.run_in_executor(None, _run_processing)

        while True:
            result = await queue.get()
            if result is None:
                break
            yield f"data: {json.dumps(result)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/api/video/{job_id}")
async def serve_video(job_id: str):
    """Serve the uploaded video so the frontend can play it."""
    video_path = UPLOAD_DIR / f"{job_id}.mp4"
    if not video_path.exists():
        raise HTTPException(status_code=404, detail="Video not found.")
    return FileResponse(str(video_path), media_type="video/mp4")


@app.delete("/api/video/{job_id}")
async def delete_video(job_id: str):
    """Cleanup uploaded video when user resets."""
    video_path = UPLOAD_DIR / f"{job_id}.mp4"
    try:
        os.remove(video_path)
    except OSError:
        pass
    return {"status": "deleted"}


class NotifyRequest(BaseModel):
    image_b64: str
    latitude: float
    longitude: float
    timestamp: str
    confidence: float
    frame_number: int


@app.post("/api/notify")
async def notify_accident(req: NotifyRequest):
    """Send a Pushover push notification with the accident frame."""
    maps_url = f"https://maps.google.com/?q={req.latitude},{req.longitude}"
    print("\n" + "="*50)
    print("[NOTIFY] 🚨 ACCIDENT ALERT")
    print(f"[NOTIFY] 📍 Location: {req.latitude}, {req.longitude}")
    print(f"[NOTIFY] 🗺️  Maps: {maps_url}")
    print(f"[NOTIFY] 🕐 Time: {req.timestamp}")
    print(f"[NOTIFY] 📊 Confidence: {req.confidence}")
    print(f"[NOTIFY] 🎞️  Frame: #{req.frame_number}")
    print("="*50)

    result = send_accident_notification(
        image_b64=req.image_b64,
        latitude=req.latitude,
        longitude=req.longitude,
        timestamp=req.timestamp,
        confidence=req.confidence,
        frame_number=req.frame_number,
    )
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["message"])
    return result


@app.get("/api/health")
async def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, reload_excludes=[".venv"])
