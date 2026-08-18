import { useState } from 'react';
import { Camera, CheckCircle2 } from 'lucide-react';
import type { ViewName } from '../types/drawing';
import type { UploadedQuestionImage } from '../services/imageUploadApi';
import { validateQuestionImagePair } from '../services/questionImagePair';
import { PhotoUploadSlot } from './PhotoUploadSlot';

const VIEW_OPTIONS: Array<{ value: ViewName; label: string }> = [
  { value: 'front', label: '主视图' },
  { value: 'top', label: '俯视图' },
  { value: 'left', label: '左视图' },
];

interface ImageSlot {
  viewType: ViewName;
  uploaded: UploadedQuestionImage | null;
}

export function PhotoUploadPanel() {
  const [slots, setSlots] = useState<[ImageSlot, ImageSlot]>([
    { viewType: 'front', uploaded: null },
    { viewType: 'top', uploaded: null },
  ]);

  const updateSlot = (index: 0 | 1, patch: Partial<ImageSlot>) => {
    setSlots((current) => {
      const next: [ImageSlot, ImageSlot] = [{ ...current[0] }, { ...current[1] }];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const pairError = validateQuestionImagePair(slots);

  return (
    <section className="panel photo-upload">
      <div className="panel-title"><Camera size={16} />拍照上传两张投影图</div>
      <p className="panel-text">每张照片只包含一个视图，并为它选择正确的视图名称。</p>

      <div className="photo-upload__slots">
        {slots.map((slot, index) => (
          <PhotoUploadSlot
            key={index}
            slotNumber={index + 1}
            viewType={slot.viewType}
            viewOptions={VIEW_OPTIONS}
            onViewTypeChange={(viewType) => updateSlot(index as 0 | 1, { viewType })}
            onUploadChange={(uploaded) => updateSlot(index as 0 | 1, { uploaded })}
          />
        ))}
      </div>

      <PairStatus error={pairError} />
    </section>
  );
}

function PairStatus({ error }: { error: string | null }) {
  if (error) return <div className="photo-upload__pair-status">{error}</div>;
  return (
    <div className="photo-upload__pair-status photo-upload__pair-status--ready">
      <CheckCircle2 size={14} />两张图片和视图名称已准备好，等待题库匹配功能接入
    </div>
  );
}
