const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface UploadedQuestionImage {
  uploadId: string;
  fileName: string;
  mimeType: string;
  size: number;
  expiresAt: string;
}

export function validateQuestionImage(file: File): string | null {
  if (!ACCEPTED_TYPES.has(file.type)) return '请选择 JPG、PNG 或 WebP 图片';
  if (file.size === 0) return '这张图片没有内容，请重新选择';
  if (file.size > MAX_IMAGE_BYTES) return '图片不能超过 10 MB';
  return null;
}

export async function uploadQuestionImage(file: File, signal?: AbortSignal): Promise<UploadedQuestionImage> {
  const response = await fetch('/api/uploads/question-image', {
    method: 'POST',
    headers: {
      'Content-Type': file.type,
      'X-Upload-Filename': encodeURIComponent(file.name),
    },
    body: file,
    signal,
  });
  const result = await response.json().catch(() => null) as (UploadedQuestionImage & { error?: string }) | null;
  if (!response.ok || !result) {
    throw new Error(result?.error || '图片上传服务暂时不可用，请确认服务已启动后重试');
  }
  return result;
}

export async function deleteQuestionImage(uploadId: string): Promise<void> {
  await fetch(`/api/uploads/question-image/${encodeURIComponent(uploadId)}`, { method: 'DELETE' });
}
