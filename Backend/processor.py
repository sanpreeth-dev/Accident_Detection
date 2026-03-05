"""
Video processor module.
Runs YOLOv8 classification on each frame to detect accidents.

Supports two modes:
  1. NEW: YOLOv8 classifier (best.pt from Colab training)  — faster, more accurate
  2. FALLBACK: Roboflow object detection model              — original approach
"""

import os
import warnings
import base64
import cv2

warnings.filterwarnings("ignore")

# ── Paths ──
WEIGHTS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "Model", "weights")
CLS_WEIGHTS = os.path.join(WEIGHTS_DIR, "accident_cls_best.pt")

# ── Model loading ──
_model = None
_mode = None  # "cls" or "roboflow"


def _get_model():
    """Load the best available model (classifier preferred)."""
    global _model, _mode

    if _model is not None:
        return _model, _mode

    # Prefer the trained classifier
    if os.path.exists(CLS_WEIGHTS):
        from ultralytics import YOLO
        _model = YOLO(CLS_WEIGHTS)
        _mode = "cls"
        print(f"✅ Loaded YOLOv8 classifier from {CLS_WEIGHTS}")
    else:
        # Fallback to old Roboflow model
        os.environ["CORE_MODEL_SAM_ENABLED"] = "False"
        os.environ["CORE_MODEL_SAM3_ENABLED"] = "False"
        os.environ["CORE_MODEL_GAZE_ENABLED"] = "False"
        os.environ["CORE_MODEL_YOLO_WORLD_ENABLED"] = "False"
        os.environ["MODEL_CACHE_DIR"] = WEIGHTS_DIR

        from inference import get_model
        _model = get_model(
            model_id="car-accident-detection-zaliq/2",
            api_key="vk3T9eUYhAtJVTlLHu0q",
        )
        _mode = "roboflow"
        print("⚠️  Classifier not found, using Roboflow model as fallback")

    return _model, _mode


# ── Classification-based processing ──
def _process_frame_cls(model, frame, confidence_threshold):
    """Classify a single frame using the YOLOv8 classifier."""
    results = model.predict(frame, verbose=False)
    r = results[0]
    probs = r.probs
    class_names = r.names

    top_class = class_names[probs.top1]
    top_conf = float(probs.top1conf)

    is_accident = (
        top_class.lower() in ("accident", "crash", "severe", "moderate")
        and top_conf >= confidence_threshold
    )

    # Draw classification label on the frame
    annotated = frame.copy()
    label = f"{top_class} {top_conf:.0%}"
    color = (0, 0, 255) if is_accident else (0, 255, 0)

    # Draw a banner at the top
    cv2.rectangle(annotated, (0, 0), (annotated.shape[1], 40), color, -1)
    cv2.putText(
        annotated, label, (10, 28),
        cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2,
    )

    detections = [{
        "class_name": top_class,
        "confidence": round(top_conf, 3),
        "bbox": [0, 0, 0, 0],  # no bounding box for classification
    }]

    return detections, annotated, is_accident


# ── Object-detection-based processing (fallback) ──
def _process_frame_roboflow(model, frame, confidence_threshold):
    """Process a frame using Roboflow object detection (fallback)."""
    results = model.infer(frame)[0]

    detections = []
    has_accident = False
    for pred in results.predictions:
        if float(pred.confidence) < confidence_threshold:
            continue
        x1 = int(pred.x - pred.width / 2)
        y1 = int(pred.y - pred.height / 2)
        x2 = int(pred.x + pred.width / 2)
        y2 = int(pred.y + pred.height / 2)

        if pred.class_name == "Accident":
            has_accident = True

        detections.append({
            "class_name": pred.class_name,
            "confidence": round(float(pred.confidence), 3),
            "bbox": [x1, y1, x2, y2],
        })

    annotated = frame.copy()
    for det in detections:
        x1, y1, x2, y2 = det["bbox"]
        color = (0, 0, 255) if det["class_name"] == "Accident" else (0, 255, 0)
        cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)
        label = f"{det['class_name']} {det['confidence']:.0%}"
        cv2.putText(
            annotated, label, (x1, y1 - 10),
            cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2,
        )

    return detections, annotated, has_accident


# ── Main video processing generator ──
def process_video(video_path: str, every_n_frames: int = 5, confidence_threshold: float = 0.65):
    """
    Generator that processes a video frame-by-frame, yielding detection results.
    Uses temporal filtering: accidents only confirmed after 3+ consecutive frames.
    """
    MIN_CONSECUTIVE = 3
    model, mode = _get_model()

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        yield {"type": "error", "message": "Could not open video file."}
        return

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_count = 0
    consecutive_accident_count = 0

    yield {
        "type": "info",
        "total_frames": total_frames,
        "fps": fps,
        "every_n_frames": every_n_frames,
        "model_mode": mode,
    }

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        frame_count += 1
        if frame_count % every_n_frames != 0:
            continue

        # Process frame based on model type
        if mode == "cls":
            detections, annotated, raw_accident = _process_frame_cls(
                model, frame, confidence_threshold
            )
        else:
            detections, annotated, raw_accident = _process_frame_roboflow(
                model, frame, confidence_threshold
            )

        # Temporal filtering
        if raw_accident:
            consecutive_accident_count += 1
        else:
            consecutive_accident_count = 0

        is_confirmed = consecutive_accident_count >= MIN_CONSECUTIVE

        # Downgrade unconfirmed accidents
        if not is_confirmed:
            for det in detections:
                if det["class_name"].lower() in ("accident", "crash", "severe", "moderate"):
                    det["class_name"] = "Possible"

        # Resize for transfer
        h, w = annotated.shape[:2]
        scale = 640 / max(h, w)
        if scale < 1:
            annotated = cv2.resize(annotated, (int(w * scale), int(h * scale)))

        _, buf = cv2.imencode(".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 70])
        frame_b64 = base64.b64encode(buf).decode("utf-8")

        yield {
            "type": "detection",
            "frame_number": frame_count,
            "total_frames": total_frames,
            "timestamp": round(frame_count / fps, 2),
            "detections": detections,
            "confirmed_accident": is_confirmed,
            "accident_streak": consecutive_accident_count,
            "annotated_frame": frame_b64,
        }

    cap.release()
    yield {"type": "done", "total_frames_processed": frame_count}
