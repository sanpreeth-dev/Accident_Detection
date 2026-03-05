export default function StatsRow({ stats, totalFrames, processing, done }) {
    if (!processing && !done) return null;

    return (
        <div className="stats-row">
            <div className="stat-card">
                <div className="stat-value danger">{stats.accidents}</div>
                <div className="stat-label">Accidents Detected</div>
            </div>
            <div className="stat-card">
                <div className="stat-value success">{stats.safe}</div>
                <div className="stat-label">Safe Frames</div>
            </div>
            <div className="stat-card">
                <div className="stat-value accent">{stats.framesProcessed}</div>
                <div className="stat-label">Frames Analyzed</div>
            </div>
            <div className="stat-card">
                <div className="stat-value accent">{totalFrames}</div>
                <div className="stat-label">Total Frames</div>
            </div>
        </div>
    );
}
