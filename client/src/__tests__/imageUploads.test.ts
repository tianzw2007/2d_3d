import { describe, expect, it } from 'vitest';
import { TemporaryImageStore, validateImageUpload } from '../../../server/imageUploads';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

describe('题目图片上传', () => {
  it('根据真实文件头接收 PNG 图片', () => {
    expect(validateImageUpload(PNG_HEADER, 'image/png')).toEqual({ ok: true, mimeType: 'image/png' });
  });

  it('拒绝伪造扩展格式的图片', () => {
    expect(validateImageUpload(PNG_HEADER, 'image/jpeg')).toEqual({
      ok: false,
      message: '图片内容与文件格式不一致',
    });
    expect(validateImageUpload(Buffer.from('not-an-image'), 'image/png')).toEqual({
      ok: false,
      message: '只支持 JPG、PNG 或 WebP 图片',
    });
  });

  it('临时图片到期后自动清理，并限制内存条目数量', () => {
    let now = 1000;
    const store = new TemporaryImageStore({ maxItems: 1, ttlMs: 100, now: () => now });
    const first = store.add(PNG_HEADER, 'image/png', '../第一题.png');
    expect(store.get(first.id)?.fileName).toBe('第一题.png');

    const second = store.add(PNG_HEADER, 'image/png', '第二题.png');
    expect(store.get(first.id)).toBeUndefined();
    expect(store.get(second.id)).toBeDefined();

    now += 101;
    expect(store.get(second.id)).toBeUndefined();
  });
});
