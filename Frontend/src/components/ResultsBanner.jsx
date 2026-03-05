import { useState, useEffect, useRef } from 'react';

const API_BASE = 'http://localhost:8000';

export default function ResultsBanner({ done, accidentCount, bestAccidentFrame }) {
    const [notifyStatus, setNotifyStatus] = useState(null);
    const [notifyMessage, setNotifyMessage] = useState('');
    const hasSentRef = useRef(false);

    // Auto-send notification when detection finishes with accidents
    useEffect(() => {
        console.log('[ResultsBanner] useEffect:', { done, accidentCount, hasBestFrame: !!bestAccidentFrame, hasSent: hasSentRef.current });

        if (!done || !bestAccidentFrame || accidentCount === 0) return;
        if (hasSentRef.current) return; // already sent
        hasSentRef.current = true;

        setNotifyStatus('sending');
        console.log('[ResultsBanner] Getting location...');

        if (!navigator.geolocation) {
            console.log('[ResultsBanner] No geolocation API, using 0,0');
            sendNotification(0, 0);
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                console.log('[ResultsBanner] Got location:', pos.coords.latitude, pos.coords.longitude);
                sendNotification(pos.coords.latitude, pos.coords.longitude);
            },
            (err) => {
                console.log('[ResultsBanner] Geolocation denied/failed:', err.message);
                sendNotification(0, 0);
            },
            { enableHighAccuracy: true, timeout: 5000 }
        );
    }, [done, bestAccidentFrame, accidentCount]);

    async function sendNotification(lat, lon) {
        try {
            const now = new Date();
            const timeStr = now.toLocaleString('en-IN', {
                dateStyle: 'medium',
                timeStyle: 'short',
            });

            console.log('[ResultsBanner] Calling /api/notify with:', { lat, lon, timeStr, confidence: bestAccidentFrame.confidence, imageLen: bestAccidentFrame.image.length });

            const res = await fetch(`${API_BASE}/api/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    image_b64: bestAccidentFrame.image,
                    latitude: lat,
                    longitude: lon,
                    timestamp: timeStr,
                    confidence: bestAccidentFrame.confidence,
                    frame_number: bestAccidentFrame.frameNumber,
                }),
            });

            console.log('[ResultsBanner] Response status:', res.status);
            const body = await res.text();
            console.log('[ResultsBanner] Response body:', body);

            if (res.ok) {
                setNotifyStatus('sent');
                setNotifyMessage('Notification sent to your devices!');
            } else {
                setNotifyStatus('error');
                setNotifyMessage(body || 'Failed to send notification');
            }
        } catch (e) {
            console.error('[ResultsBanner] Fetch error:', e);
            setNotifyStatus('error');
            setNotifyMessage('Network error — could not send notification');
        }
    }

    if (!done) return null;

    return (
        <>
            {/* Done Banner */}
            <div className={`done-banner ${accidentCount > 0 ? 'has-accidents' : 'no-accidents'}`}>
                {accidentCount > 0
                    ? `⚠️ Analysis complete — ${accidentCount} frame(s) with accidents detected!`
                    : '✅ Analysis complete — No accidents detected in this video.'}
            </div>

            {/* Notification Status */}
            {notifyStatus && (
                <div className={`notify-status ${notifyStatus}`}>
                    {notifyStatus === 'sending' && '📱 Sending notification to your devices...'}
                    {notifyStatus === 'sent' && `✅ ${notifyMessage}`}
                    {notifyStatus === 'error' && `❌ ${notifyMessage}`}
                </div>
            )}

            {/* Best Accident Frame */}
            {bestAccidentFrame && (
                <div className="best-frame-section">
                    <div className="frame-preview">
                        <div className="frame-preview-header">
                            <span>
                                🔴 Highest Confidence Accident — Frame {bestAccidentFrame.frameNumber} ({bestAccidentFrame.timestamp}s) — {(bestAccidentFrame.confidence * 100).toFixed(1)}%
                            </span>
                        </div>
                        <div className="frame-img-container">
                            <img
                                src={`data:image/jpeg;base64,${bestAccidentFrame.image}`}
                                alt={`Best accident frame ${bestAccidentFrame.frameNumber}`}
                            />
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
