import type { ViewName } from '../types/drawing';
import type { UploadedQuestionImage } from './imageUploadApi';

interface QuestionImageSlot {
  viewType: ViewName;
  uploaded: UploadedQuestionImage | null;
}

/** 两张图都上传且视图名称不重复时，才允许进入后续题库匹配。 */
export function validateQuestionImagePair(slots: readonly QuestionImageSlot[]): string | null {
  if (slots.length !== 2 || slots.some((slot) => !slot.uploaded)) return '请分别上传两张独立的投影视图';
  if (slots[0].viewType === slots[1].viewType) return '两张图片的视图名称不能相同';
  return null;
}
