import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardPaste, ImagePlus, LoaderCircle, Trash2 } from 'lucide-react';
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
  const slotRef = useRef<HTMLDivElement>(null);
  const requestNumber = useRef(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadState, setUploadState] = useState<UploadState>({ stage: 'idle' });
  const [dragging, setDragging] = useState(false);
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const chooseFile = () => inputRef.current?.click();

  const showPasteError = (message: string) => {
    setUploadState({ stage: 'error', message });
  };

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
    setPasteHint(null);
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

  const acceptClipboardFile = (blob: Blob) => {
    const extension = extensionForMimeType(blob.type);
    const fileName = `粘贴图片-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
    void acceptFile(new File([blob], fileName, { type: blob.type, lastModified: Date.now() }));
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const imageItem = Array.from(event.clipboardData.items).find(
      (item) => item.kind === 'file' && item.type.startsWith('image/'),
    );
    const image = imageItem?.getAsFile();
    if (!image) {
      showPasteError('剪贴板中没有图片，请先复制图片或截图');
      return;
    }
    event.preventDefault();
    setPasteHint(null);
    acceptClipboardFile(image);
  };

  const focusForKeyboardPaste = () => {
    slotRef.current?.focus();
    setPasteHint('上传框已聚焦，现在按 Ctrl+V 即可粘贴图片');
  };

  const pasteFromClipboard = async () => {
    if (!navigator.clipboard?.read) {
      focusForKeyboardPaste();
      return;
    }
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((type) => type.startsWith('image/'));
        if (!imageType) continue;
        acceptClipboardFile(await item.getType(imageType));
        return;
      }
      showPasteError('剪贴板中没有图片，请先复制图片或截图');
    } catch {
      // 浏览器会在未授予 clipboard-read 权限时拒绝一键读取，但用户触发的粘贴事件仍可用。
      // 因此不把它显示成上传错误，直接进入无需额外权限的 Ctrl+V 流程。
      focusForKeyboardPaste();
    }
  };

  return (
    <div
      ref={slotRef}
      className="photo-upload__slot"
      tabIndex={0}
      onPaste={handlePaste}
      aria-label={`图片 ${slotNumber} 上传区域，支持按 Ctrl+V 粘贴图片`}
    >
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
        <>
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
            <strong>拍照、选择或拖入图片</strong>
            <small>JPG、PNG、WebP，最大 10 MB</small>
          </button>
          <div className="photo-upload__paste-row">
            <button className="tool-btn photo-upload__paste-button" type="button" onClick={() => void pasteFromClipboard()}>
              <ClipboardPaste size={14} />粘贴图片
            </button>
            <small aria-live="polite">{pasteHint ?? '若浏览器限制一键读取，点击后按 Ctrl+V 即可'}</small>
          </div>
        </>
      ) : (
        <div className="photo-upload__preview-wrap">
          <img className="photo-upload__preview" src={previewUrl} alt={`上传的第 ${slotNumber} 张投影图`} />
          <div className="photo-upload__meta">
            <span title={file?.name}>{file?.name}</span>
            <span>{file ? formatBytes(file.size) : ''}</span>
          </div>
          <div className="photo-upload__actions">
            <button className="tool-btn" type="button" onClick={chooseFile}>重新拍摄或选择</button>
            <button className="tool-btn" type="button" onClick={() => void pasteFromClipboard()}><ClipboardPaste size={13} />粘贴替换</button>
            <button className="tool-btn" type="button" onClick={clearFile}><Trash2 size={13} />删除</button>
          </div>
          {pasteHint && <small className="photo-upload__paste-hint" aria-live="polite">{pasteHint}</small>}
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

function extensionForMimeType(mimeType: string): string {
  if (mimeType === 'image/jpeg') return 'jpg';
  if (mimeType === 'image/webp') return 'webp';
  return 'png';
}
