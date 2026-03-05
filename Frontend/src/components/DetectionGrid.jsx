import DetectionLog from './DetectionLog';

export default function DetectionGrid({
    videoRef, videoUrl, processing,
    frameImage, currentFrame,
    logEntries, accidentCount, done,
}) {
    if (!processing && !done) return null;

    return (
        <div className="content-grid-3">
            {/* Original Video */}
            <div className="frame-preview">
                <div className="frame-preview-header">
                    <span>📹 Original Video</span>
                </div>
                <div className="frame-img-container">
                    <video
                        ref={videoRef}
                        src={videoUrl}
                        controls
                        muted
                        autoPlay={processing}
                        className="video-player"
                    />
                </div>
            </div>

            {/* AI Detection Feed */}
            <div className="frame-preview">
                <div className="frame-preview-header">
                    {processing && <span className="live-dot" />}
                    <span>{processing ? 'AI Detection Feed' : 'Last Processed Frame'}</span>
                </div>
                <div className="frame-img-container">
                    {frameImage ? (
                        <img
                            src={`data:image/jpeg;base64,${frameImage}`}
                            alt={`Frame ${currentFrame}`}
                        />
                    ) : (
                        <span className="frame-img-placeholder">Waiting for first frame…</span>
                    )}
                </div>
            </div>

            {/* Detection Log */}
            <DetectionLog
                logEntries={logEntries}
                accidentCount={accidentCount}
                done={done}
            />
        </div>
    );
}
