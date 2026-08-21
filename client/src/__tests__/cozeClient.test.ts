import { describe, expect, it } from 'vitest';
import { CozeError, parseCozeSse } from '../../../server/cozeClient';

describe('parseCozeSse', () => {
  it('优先返回已完成的最终回答', () => {
    const raw = [
      'event:conversation.message.delta',
      'data:{"role":"assistant","type":"answer","content":"第一段"}',
      '',
      'event:conversation.message.completed',
      'data:{"role":"assistant","type":"answer","content":"完整回答"}',
      '',
      'event:done',
      'data:[DONE]',
      '',
    ].join('\n');

    expect(parseCozeSse(raw)).toBe('完整回答');
  });

  it('没有 completed 事件时拼接增量回答', () => {
    const raw = [
      'event:conversation.message.delta',
      'data:{"role":"assistant","type":"answer","content":"这里应"}',
      '',
      'event:conversation.message.delta',
      'data:{"role":"assistant","type":"answer","content":"使用虚线。"}',
      '',
    ].join('\n');

    expect(parseCozeSse(raw)).toBe('这里应使用虚线。');
  });

  it('失败事件且没有回答时抛出可识别错误', () => {
    const raw = [
      'event:conversation.chat.failed',
      'data:{"last_error":{"msg":"工作流执行失败"}}',
      '',
    ].join('\n');

    expect(() => parseCozeSse(raw)).toThrow(CozeError);
  });
});
