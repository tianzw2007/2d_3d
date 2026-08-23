import { describe, expect, it } from 'vitest';
import { validateQuestionImagePair } from '../services/questionImagePair';
import type { UploadedQuestionImage } from '../services/imageUploadApi';

const uploaded: UploadedQuestionImage = {
  uploadId: 'image-1',
  fileName: '题目.png',
  mimeType: 'image/png',
  size: 100,
  expiresAt: '2026-08-18T00:00:00.000Z',
};

describe('双视图上传契约', () => {
  it('要求两张图片都已上传', () => {
    expect(validateQuestionImagePair([
      { viewType: 'front', uploaded },
      { viewType: 'top', uploaded: null },
    ])).toBe('请分别上传两张独立的投影视图');
  });

  it('拒绝重复的视图名称', () => {
    expect(validateQuestionImagePair([
      { viewType: 'front', uploaded },
      { viewType: 'front', uploaded: { ...uploaded, uploadId: 'image-2' } },
    ])).toBe('两张图片的视图名称不能相同');
  });

  it('接受两张不同名称的独立视图', () => {
    expect(validateQuestionImagePair([
      { viewType: 'front', uploaded },
      { viewType: 'left', uploaded: { ...uploaded, uploadId: 'image-2' } },
    ])).toBeNull();
  });
});
