export default function Controls({
    everyN, setEveryN,
    confidence, setConfidence,
    processing, file, done,
    onStart, onReset,
}) {
    return (
        <div className="controls">
            <div className="frame-skip-control">
                <span>Analyze every</span>
                <select value={everyN} onChange={(e) => setEveryN(Number(e.target.value))} disabled={processing}>
                    <option value={1}>1</option>
                    <option value={3}>3</option>
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                    <option value={30}>30</option>
                </select>
                <span>frames</span>
            </div>

            <div className="frame-skip-control">
                <span>Confidence</span>
                <input
                    type="range"
                    min="0.3"
                    max="0.95"
                    step="0.05"
                    value={confidence}
                    onChange={(e) => setConfidence(Number(e.target.value))}
                    disabled={processing}
                    style={{ width: 80, accentColor: 'var(--accent)' }}
                />
                <span>{Math.round(confidence * 100)}%</span>
            </div>

            <button
                className="btn btn-primary"
                disabled={!file || processing}
                onClick={onStart}
            >
                {processing ? (
                    <>
                        <span className="spinner" /> Processing…
                    </>
                ) : (
                    '🚀 Start Detection'
                )}
            </button>

            {(done || file) && !processing && (
                <button className="btn btn-secondary" onClick={onReset}>
                    ↻ Reset
                </button>
            )}
        </div>
    );
}
