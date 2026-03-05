import { useState, useRef, useCallback } from 'react';
import './App.css';

import Header from './components/Header';
import UploadZone from './components/UploadZone';
import Controls from './components/Controls';
import ProgressBar from './components/ProgressBar';
import StatsRow from './components/StatsRow';
import DetectionGrid from './components/DetectionGrid';
import ResultsBanner from './components/ResultsBanner';

const API_BASE = 'http://localhost:8000';

function App() {
  // ── State ──
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [frameImage, setFrameImage] = useState(null);
  const [logEntries, setLogEntries] = useState([]);
  const [stats, setStats] = useState({ accidents: 0, safe: 0, framesProcessed: 0 });
  const [done, setDone] = useState(false);
  const [everyN, setEveryN] = useState(5);
  const [confidence, setConfidence] = useState(0.65);
  const [videoUrl, setVideoUrl] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [bestAccidentFrame, setBestAccidentFrame] = useState(null);

  const videoRef = useRef(null);

  // ── Handlers ──
  const reset = useCallback(() => {
    if (jobId) {
      fetch(`${API_BASE}/api/video/${jobId}`, { method: 'DELETE' }).catch(() => { });
    }
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setFile(null);
    setProcessing(false);
    setProgress(0);
    setTotalFrames(0);
    setCurrentFrame(0);
    setFrameImage(null);
    setLogEntries([]);
    setStats({ accidents: 0, safe: 0, framesProcessed: 0 });
    setDone(false);
    setVideoUrl(null);
    setJobId(null);
    setBestAccidentFrame(null);
  }, [jobId, videoUrl]);

  const handleFile = useCallback((f) => {
    if (f && f.type.startsWith('video/')) {
      setFile(f);
      setDone(false);
      setLogEntries([]);
      setStats({ accidents: 0, safe: 0, framesProcessed: 0 });
      setFrameImage(null);
      setProgress(0);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(f));
    }
  }, [videoUrl]);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  }, [handleFile]);

  const startProcessing = useCallback(async () => {
    if (!file) return;
    setProcessing(true);
    setDone(false);
    setLogEntries([]);
    setStats({ accidents: 0, safe: 0, framesProcessed: 0 });
    setProgress(0);
    setFrameImage(null);
    setBestAccidentFrame(null);

    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => { });
    }

    try {
      const formData = new FormData();
      formData.append('file', file);

      const uploadRes = await fetch(`${API_BASE}/api/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!uploadRes.ok) throw new Error('Upload failed');
      const { job_id } = await uploadRes.json();
      setJobId(job_id);

      const eventSource = new EventSource(
        `${API_BASE}/api/stream/${job_id}?every_n=${everyN}&confidence=${confidence}`
      );

      eventSource.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.type === 'info') {
          setTotalFrames(data.total_frames);
        }

        if (data.type === 'detection') {
          setCurrentFrame(data.frame_number);
          setProgress(
            data.total_frames > 0
              ? Math.round((data.frame_number / data.total_frames) * 100)
              : 0
          );
          setFrameImage(data.annotated_frame);

          if (videoRef.current && data.timestamp) {
            videoRef.current.currentTime = data.timestamp;
          }

          setStats((prev) => ({
            accidents: prev.accidents + (data.confirmed_accident ? 1 : 0),
            safe: prev.safe + (data.confirmed_accident ? 0 : 1),
            framesProcessed: prev.framesProcessed + 1,
          }));

          if (data.confirmed_accident && data.detections.length > 0) {
            const topDet = data.detections.reduce(
              (best, d) => (d.confidence > best.confidence ? d : best),
              data.detections[0]
            );
            setBestAccidentFrame((prev) => {
              if (!prev || topDet.confidence > prev.confidence) {
                return {
                  image: data.annotated_frame,
                  confidence: topDet.confidence,
                  frameNumber: data.frame_number,
                  timestamp: data.timestamp,
                };
              }
              return prev;
            });
          }

          if (data.detections.length > 0) {
            data.detections.forEach((det) => {
              setLogEntries((prev) => [
                ...prev,
                {
                  frame: data.frame_number,
                  timestamp: data.timestamp,
                  className: det.class_name,
                  confidence: det.confidence,
                  isAccident: det.class_name === 'Accident',
                  isPossible: det.class_name === 'Possible',
                },
              ]);
            });
          } else {
            setLogEntries((prev) => [
              ...prev,
              {
                frame: data.frame_number,
                timestamp: data.timestamp,
                className: 'No detection',
                confidence: 0,
                isAccident: false,
                isPossible: false,
              },
            ]);
          }
        }

        if (data.type === 'done') {
          setProgress(100);
          setDone(true);
          setProcessing(false);
          eventSource.close();
          if (videoRef.current) videoRef.current.pause();
        }

        if (data.type === 'error') {
          console.error(data.message);
          setProcessing(false);
          eventSource.close();
        }
      };

      eventSource.onerror = () => {
        setProcessing(false);
        setDone(true);
        eventSource.close();
      };
    } catch (err) {
      console.error(err);
      setProcessing(false);
    }
  }, [file, everyN, confidence]);

  const accidentCount = stats.accidents;

  // ── Render ──
  return (
    <div className="app">
      <Header />

      <UploadZone
        file={file}
        processing={processing}
        dragOver={dragOver}
        setDragOver={setDragOver}
        onDrop={onDrop}
        onFileSelect={handleFile}
      />

      <Controls
        everyN={everyN}
        setEveryN={setEveryN}
        confidence={confidence}
        setConfidence={setConfidence}
        processing={processing}
        file={file}
        done={done}
        onStart={startProcessing}
        onReset={reset}
      />

      {/* Video Preview (before processing) */}
      {videoUrl && !processing && !done && (
        <div className="video-preview-section">
          <div className="frame-preview">
            <div className="frame-preview-header">
              <span>📹 Video Preview</span>
            </div>
            <div className="frame-img-container">
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                muted
                className="video-player"
              />
            </div>
          </div>
        </div>
      )}

      <ProgressBar
        processing={processing}
        done={done}
        currentFrame={currentFrame}
        totalFrames={totalFrames}
        progress={progress}
      />

      <StatsRow
        stats={stats}
        totalFrames={totalFrames}
        processing={processing}
        done={done}
      />

      <DetectionGrid
        videoRef={videoRef}
        videoUrl={videoUrl}
        processing={processing}
        frameImage={frameImage}
        currentFrame={currentFrame}
        logEntries={logEntries}
        accidentCount={accidentCount}
        done={done}
      />

      <ResultsBanner
        done={done}
        accidentCount={accidentCount}
        bestAccidentFrame={bestAccidentFrame}
      />
    </div>
  );
}

export default App;
