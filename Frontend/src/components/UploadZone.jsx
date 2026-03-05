import { useRef } from 'react';

export default function UploadZone({ file, processing, dragOver, setDragOver, onDrop, onFileSelect }) {
    const fileInputRef = useRef(null);

    return (
        <div
            className={`upload-zone ${dragOver ? 'drag-over' : ''} ${processing ? 'disabled' : ''}`}
            onClick={() => !processing && fileInputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
        >
            <div className="upload-icon">🎬</div>
            <div className="upload-title">
                {file ? 'File Selected — Click Detect to Start' : 'Drag & drop your video here'}
            </div>
            <div className="upload-sub">
                {file ? '' : 'or click to browse • MP4, AVI, MOV, MKV'}
            </div>
            {file && (
                <div className="file-info">
                    <span className="file-name">📹 {file.name}</span>
                    <span className="upload-sub">
                        ({(file.size / (1024 * 1024)).toFixed(1)} MB)
                    </span>
                </div>
            )}
            <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                style={{ display: 'none' }}
                onChange={(e) => onFileSelect(e.target.files[0])}
            />
        </div>
    );
}
