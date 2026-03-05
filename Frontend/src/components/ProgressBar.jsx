export default function ProgressBar({ processing, done, currentFrame, totalFrames, progress }) {
    if (!processing && !done) return null;

    return (
        <div className="progress-section">
            <div className="progress-header">
                <span className="progress-label">
                    {done ? 'Complete' : `Frame ${currentFrame} / ${totalFrames}`}
                </span>
                <span className="progress-percent">{progress}%</span>
            </div>
            <div className="progress-bar-bg">
                <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
        </div>
    );
}
