import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, LoaderCircle, Trash2 } from 'lucide-react';
import type { ViewName } from '../types/drawing';
import {
  deleteQuestionImage,
  uploadQuestionImage,
  validateQuestionImage,
  type UploadedQuestionImage,
} from '../services/imageUploadApi';

type UploadState =
  | { stage: 'idle' }
  | { stage: 'uploading' }
  | { stage: 'uploaded'; record: UploadedQuestionImage }
  | { stage: 'error'; message: string };

interface Props {
  slotNumber: number;
  viewType: ViewName;
  viewOptions: Array<{ value: ViewName; label: string }>;
  onViewTypeChange: (viewType: ViewName) => void;
  onUploadChange: (record: UploadedQuestionImage | null) => void;
}

export function PhotoUploadSlot({
  slotNumber,
  viewType,
  viewOptions,
  onViewTypeChange,
  onUploadChange,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const requestNumber = useRef(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadState, setUploadState] = useState<UploadState>({ stage: 'idle' });
  const [dragging, setDragging] = useState(false);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const chooseFile = () => inputRef.current?.click();

  const acceptFile = async (nextFile: File) => {
    const validationError = validateQuestionImage(nextFile);
    if (validationError) {
      setUploadState({ stage: 'error', message: validationError });
      return;
    }

    requestNumber.current += 1;
    const currentRequest = requestNumber.current;
    const previousUploadId = uploadState.stage === 'uploaded' ? uploadState.record.uploadId : null;
    if (previousUploadId) void deleteQuestionImage(previousUploadId);

    onUploadChange(null);
    setFile(nextFile);
    setPreviewUrl(URL.createObjectURL(nextFile));
    setUploadState({ stage: 'uploading' });

    try {
      const record = await uploadQuestionImage(nextFile);
      if (currentRequest !== requestNumber.current) {
        void deleteQuestionImage(record.uploadId);
        return;
      }
      setUploadState({ stage: 'uploaded', record });
      onUploadChange(record);
    } catch (error) {
      if (currentRequest !== requestNumber.current) return;
      setUploadState({
        stage: 'error',
        message: error instanceof Error ? error.message : '图片上传失败，请重试',
      });
    }
  };

  const clearFile = () => {
    requestNumber.current += 1;
    if (uploadState.stage === 'uploaded') void deleteQuestionImage(uploadState.record.uploadId);
    onUploadChange(null);
    setPreviewUrl(null);
    setFile(null);
    setUploadState({ stage: 'idle' });
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="photo-upload__slot">
      <div className="photo-upload__slot-header">
        <strong>图片 {slotNumber}</strong>
        <label>
          <span>视图名称</span>
          <select value={viewType} onChange={(event) => onViewTypeChange(event.target.value as ViewName)}>
            {viewOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      <input
        ref={inputRef}
        className="photo-upload__input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={(event) => {
          const selected = event.target.files?.[0];
          if (selected) void acceptFile(selected);
        }}
      />

      {!previewUrl ? (
        <button
          type="button"
          className={`photo-upload__dropzone${dragging ? ' photo-upload__dropzone--dragging' : ''}`}
          onClick={chooseFile}
          onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const dropped = event.dataTransfer.files[0];
            if (dropped) void acceptFile(dropped);
          }}
        >
          <ImagePlus size={22} />
          <strong>拍照或选择图片</strong>
          <small>JPG、PNG、WebP，最大 10 MB</small>
        </button>
      ) : (
        <div className="photo-upload__preview-wrap">
          <img className="photo-upload__preview" src={previewUrl} alt={`上传的第 ${slotNumber} 张投影图`} />
          <div className="photo-upload__meta">
            <span title={file?.name}>{file?.name}</span>
            <span>{file ? formatBytes(file.size) : ''}</span>
          </div>
          <div className="photo-upload__actions">
            <button className="tool-btn" type="button" onClick={chooseFile}>重新拍摄</button>
            <button className="tool-btn" type="button" onClick={clearFile}><Trash2 size={13} />删除</button>
          </div>
        </div>
      )}

      <UploadStatus state={uploadState} />
    </div>
  );
}

function UploadStatus({ state }: { state: UploadState }) {
  if (state.stage === 'idle') return null;
  if (state.stage === 'uploading') {
    return <div className="photo-upload__status"><LoaderCircle className="spin" size={14} />正在上传…</div>;
  }
  if (state.stage === 'error') {
    return <div className="photo-upload__status photo-upload__status--error"><AlertCircle size={14} />{state.message}</div>;
  }
  return <div className="photo-upload__status photo-upload__status--success"><CheckCircle2 size={14} />上传成功</div>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
