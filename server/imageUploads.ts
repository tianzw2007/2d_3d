import { randomUUID } from 'node:crypto';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface TemporaryImageRecord {
  id: string;
  fileName: string;
  mimeType: (typeof ACCEPTED_IMAGE_TYPES)[number];
  size: number;
  data: Buffer;
  createdAt: number;
  expiresAt: number;
}

interface StoreOptions {
  maxItems?: number;
  ttlMs?: number;
  now?: () => number;
}

/**
 * 识别前的临时图片仓库。图片只保存在服务端内存中，到期或重启后自动消失。
 * 后续题库匹配服务可以通过 get(id) 读取图片，不需要改变上传协议。
 */
export class TemporaryImageStore {
  private readonly records = new Map<string, TemporaryImageRecord>();
  private readonly maxItems: number;
  private readonly ttlMs: number;
  private readonly now: () => number;

  constructor({ maxItems = 8, ttlMs = 30 * 60 * 1000, now = Date.now }: StoreOptions = {}) {
    this.maxItems = maxItems;
    this.ttlMs = ttlMs;
    this.now = now;
  }

  add(data: Buffer, mimeType: TemporaryImageRecord['mimeType'], fileName: string): TemporaryImageRecord {
    this.prune();
    while (this.records.size >= this.maxItems) {
      const oldestId = this.records.keys().next().value as string | undefined;
      if (!oldestId) break;
      this.records.delete(oldestId);
    }

    const createdAt = this.now();
    const record: TemporaryImageRecord = {
      id: randomUUID(),
      fileName: sanitizeFileName(fileName),
      mimeType,
      size: data.byteLength,
      data,
      createdAt,
      expiresAt: createdAt + this.ttlMs,
    };
    this.records.set(record.id, record);
    return record;
  }

  get(id: string): TemporaryImageRecord | undefined {
    this.prune();
    return this.records.get(id);
  }

  delete(id: string): boolean {
    return this.records.delete(id);
  }

  private prune(): void {
    const now = this.now();
    for (const [id, record] of this.records) {
      if (record.expiresAt <= now) this.records.delete(id);
    }
  }
}

export function validateImageUpload(
  data: Buffer,
  advertisedMimeType: string,
): { ok: true; mimeType: TemporaryImageRecord['mimeType'] } | { ok: false; message: string } {
  if (data.byteLength === 0) return { ok: false, message: '没有收到图片内容' };
  if (data.byteLength > MAX_IMAGE_BYTES) return { ok: false, message: '图片不能超过 10 MB' };

  const detectedMimeType = detectImageMimeType(data);
  if (!detectedMimeType) return { ok: false, message: '只支持 JPG、PNG 或 WebP 图片' };
  if (advertisedMimeType && advertisedMimeType !== detectedMimeType) {
    return { ok: false, message: '图片内容与文件格式不一致' };
  }
  return { ok: true, mimeType: detectedMimeType };
}

function detectImageMimeType(data: Buffer): TemporaryImageRecord['mimeType'] | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data.subarray(1, 4).toString('ascii') === 'PNG' &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) return 'image/png';
  if (
    data.length >= 12 &&
    data.subarray(0, 4).toString('ascii') === 'RIFF' &&
    data.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return 'image/webp';
  return null;
}

function sanitizeFileName(fileName: string): string {
  const baseName = fileName.replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f<>:"|?*]/g, '_').trim();
  return (baseName || 'question-image').slice(0, 120);
}
