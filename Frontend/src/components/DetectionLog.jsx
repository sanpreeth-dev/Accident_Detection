import { useEffect, useRef } from 'react';

export default function DetectionLog({ logEntries, accidentCount, done }) {
    const logRef = useRef(null);

    useEffect(() => {
        if (logRef.current) {
            logRef.current.scrollTop = logRef.current.scrollHeight;
        }
    }, [logEntries]);

    return (
        <div className="detection-log">
            <div className="detection-log-header">
                <span>Detection Log</span>
                {accidentCount > 0 ? (
                    <span className="badge badge-danger">⚠ {accidentCount} accident(s)</span>
                ) : (
                    done && <span className="badge badge-success">✓ All clear</span>
                )}
            </div>
            <div className="log-entries" ref={logRef}>
                {logEntries.map((entry, i) => (
                    <div
                        key={i}
                        className={`log-entry ${entry.isAccident ? 'accident' : entry.isPossible ? 'possible' : 'safe'}`}
                    >
                        <span className="log-frame">F{entry.frame}</span>
                        <span className="log-class">
                            {entry.isAccident ? '🔴' : entry.isPossible ? '🟡' : '🟢'} {entry.className}
                        </span>
                        {entry.confidence > 0 && (
                            <span className="log-confidence">
                                {(entry.confidence * 100).toFixed(1)}%
                            </span>
                        )}
                    </div>
                ))}
                {logEntries.length === 0 && (
                    <div className="log-entry safe">
                        <span className="log-frame">—</span>
                        <span className="log-class">Waiting for detections…</span>
                    </div>
                )}
            </div>
        </div>
    );
}
